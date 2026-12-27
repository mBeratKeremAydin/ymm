import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import { gir, KISILER, ortakKur, sahteSunucu, type Ortak } from './sahte'
import { sunucuAc } from './sunucu'

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())

async function cihaz(browser: Browser, ayar: BrowserContextOptions, ortak: Ortak, sira: number) {
  const c = await browser.newContext({ ...ayar, serviceWorkers: 'block' })
  const kayit = await sahteSunucu(c, { ortak, sira })
  const page = await c.newPage()
  await page.goto(site.adres)
  await gir(page)
  await expect(page.getByRole('link', { name: 'Plan' })).toBeVisible()
  await page.evaluate(() => void (location.hash = '#/gun/2026-12-28'))
  await expect(page.getByRole('heading', { name: /Yapılacaklar/ })).toBeVisible()
  await expect.poll(() => ortak.bagli.size).toBeGreaterThan(sira)
  return { page, kayit }
}
const kutu = (p: Page, ad: string | RegExp) => p.getByRole('checkbox', { name: ad })

test('işaret ve not diğer cihazda birkaç saniyede görünür', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const a = await cihaz(browser, contextOptions, ortak, 0)
  const b = await cihaz(browser, contextOptions, ortak, 1)
  await kutu(a.page, /A1 İlk konu/).check()
  await expect(kutu(b.page, /A1 İlk konu/)).toBeChecked({ timeout: 4000 })
  await expect(b.page.locator('.adimlar li').first()).toContainText('Deneme')
  await expect(b.page.getByRole('heading', { name: 'Yapılacaklar (1/4)' })).toBeVisible()

  // Biri yazarken diğerinin yaptığı değişiklik yazılanı silmez, notlar birbirine karışmaz.
  await a.page.getByLabel('Senin notun').pressSequentially('Birinci ')
  await b.page.getByLabel('Senin notun').fill('İkinci kişinin notu')
  await a.page.getByLabel('Senin notun').pressSequentially('kişinin notu')
  await expect(a.page.locator('.diger-not')).toContainText('İkinci kişinin notu', { timeout: 5000 })
  await expect(b.page.locator('.diger-not')).toContainText('Birinci kişinin notu', { timeout: 5000 })
  await expect(a.page.getByLabel('Senin notun')).toHaveValue('Birinci kişinin notu')

  await kutu(b.page, /A1 İlk konu/).uncheck()
  await expect(kutu(a.page, /A1 İlk konu/)).not.toBeChecked({ timeout: 4000 })
})

test('internetsiz işaret kaybolmaz, sonradan gider, yenisini ezmez', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const a = await cihaz(browser, contextOptions, ortak, 0)
  a.kayit.kapali = true
  await kutu(a.page, /A1 İlk konu/).check()
  await kutu(a.page, /A2 İkinci konu/).check()
  await expect(a.page.getByText('internet gelince gönderilecek').first()).toBeVisible()
  await a.page.waitForTimeout(300)
  // Bu sırada başka cihaz ikinci konuyu daha sonra değiştirdi.
  ortak.satir.set('adim:2026-12-28:A2', { anahtar: 'adim:2026-12-28:A2', deger: { t: false }, kullanici: KISILER[1]!.kullanici, zaman: new Date().toISOString() })
  await a.page.reload()
  await expect(kutu(a.page, /A1 İlk konu/)).toBeChecked()
  a.kayit.kapali = false
  await a.page.evaluate(() => void dispatchEvent(new Event('online')))
  await expect(a.page.getByText('internet gelince gönderilecek')).toHaveCount(0, { timeout: 15_000 })
  await expect(kutu(a.page, /A1 İlk konu/)).toBeChecked()
  await expect(kutu(a.page, /A2 İkinci konu/)).not.toBeChecked()
  expect(ortak.satir.get('adim:2026-12-28:A1')!.deger).toEqual({ t: true })
})

test('not hemen başka ekrana geçilince de kaydolur; plan işaretleri doğru', async ({ browser, contextOptions }, bilgi) => {
  const ortak = ortakKur()
  const { page } = await cihaz(browser, contextOptions, ortak, 0)
  await page.getByLabel('Senin notun').fill('Yarım kalmasın')
  await page.getByRole('link', { name: 'Plan' }).click()
  await expect.poll(() => ortak.satir.get(`not:2026-12-28:${KISILER[0]!.kullanici}`)?.deger).toEqual({ m: 'Yarım kalmasın' })
  await page.goBack()
  await expect(page.getByLabel('Senin notun')).toHaveValue('Yarım kalmasın')
  for (const k of await page.getByRole('checkbox').all()) await k.check()
  await expect(page.getByRole('heading', { name: 'Yapılacaklar (4/4)' })).toBeVisible()
  await page.screenshot({ path: `test-results/takip-${bilgi.project.name}.png`, fullPage: true })
  await page.evaluate(() => void (location.hash = '#/gun/2026-12-29'))
  await kutu(page, /A2 İkinci konu/).check()
  await page.clock.setFixedTime('2027-01-05T09:00:00Z')
  await page.evaluate(() => void (location.hash = '#/plan'))
  await page.reload()
  const ad = (t: string) => page.locator(`.takvim a[href="#/gun/${t}"]`)
  await expect(ad('2026-12-28')).toHaveAttribute('aria-label', /Yapıldı$/)
  await expect(ad('2026-12-29')).toHaveAttribute('aria-label', /Yarım$/)
  await expect(ad('2027-01-02')).toHaveAttribute('aria-label', /Birinci Ders$/)
  await expect(ad('2027-01-04')).toHaveAttribute('aria-label', /Yapılmadı$/)
  await expect(ad('2027-04-09')).not.toHaveAttribute('aria-label', /Yap/)
  await page.screenshot({ path: `test-results/takip-plan-${bilgi.project.name}.png` })
})

test('gönderilmemiş değişiklik varken çıkış uyarır', async ({ browser, contextOptions }) => {
  const a = await cihaz(browser, contextOptions, ortakKur(), 0)
  a.kayit.kapali = true
  await kutu(a.page, /A1 İlk konu/).check()
  await a.page.evaluate(() => void (location.hash = '#/ayarlar'))
  const uyari = a.page.waitForEvent('dialog')
  void a.page.getByRole('button', { name: 'Çıkış yap' }).click()
  const d = await uyari
  expect(d.message()).toContain('gönderilmemiş')
  await d.dismiss()
  await expect(a.page.getByRole('button', { name: 'Çıkış yap' })).toBeVisible()
})
