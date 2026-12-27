import { readFile } from 'node:fs/promises'
import { expect, test as temel, webkit, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { ornekPdf } from './ornek'
import { gir, KISILER, ortakKur, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

const git = (p: Page, yol: string) => p.evaluate((y) => void (location.hash = y), yol)
const bolum = (p: Page, ad: string) => p.locator('section', { has: p.getByRole('heading', { name: ad, exact: true }) })

// WebKit'in test aracı, servis çalışanı açıkken sahte sunucuya giden istekleri yakalayamıyor.
const iphone = (ad: string) => ad === 'iphone'
// Geçici oturumda saklanan dosyalar her yenilemede silinir, bu yüzden iPhone'da kalıcı oturum açılır.
const test = temel.extend({
  context: async ({ context, contextOptions }, use, bilgi) => {
    if (!iphone(bilgi.project.name)) return use(context)
    const c = await webkit.launchPersistentContext(bilgi.outputPath('profil'), { ...contextOptions, serviceWorkers: 'block' })
    await use(c)
    await c.close()
  },
})

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())

test('uçak modu: indirilen hafta, işaret ve not; internet gelince gider', async ({ page }, bilgi) => {
  const ortak = ortakKur()
  const kayit = await sahteSunucu(page.context(), { ortak })
  await page.clock.setFixedTime('2026-12-27T09:00:00Z')
  await page.goto(site.adres)
  if (!iphone(bilgi.project.name)) await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true)
  await gir(page)
  await page.getByRole('link', { name: 'Ayarlar' }).click()
  const b = bolum(page, 'İnternetsiz kullanım')
  await expect(b.locator('li')).toHaveCount(2)
  await b.getByRole('button', { name: '28 Aralık haftasını indir' }).click()
  await expect(b.getByText('✓ Cihazda')).toHaveCount(1)
  // 28 Aralık, 29 Aralık ve 2 Ocak; sonraki hafta inmez.
  expect(kayit.inen.sort()).toEqual(['2026-12-28/1.pdf', '2026-12-28/4.pdf', '2026-12-29/1.pdf', '2026-12-29/4.pdf', '2027-01-02/1.pdf', '2027-01-02/4.pdf'])
  await b.screenshot({ path: `test-results/internetsiz-${bilgi.project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  // Hem site hem sunucu kapanır, uygulama yeniden açılır.
  kayit.kapali = true
  if (!iphone(bilgi.project.name)) await site.kapat()
  await git(page, '#/gun/2026-12-29')
  await page.reload()
  await expect(page.getByRole('heading', { name: /Yapılacaklar/ })).toBeVisible()
  await page.getByRole('checkbox', { name: /A1 İlk konu/ }).check()
  await page.getByLabel('Senin notun').fill('Uçakta yazıldı')
  await expect(page.getByText('internet gelince gönderilecek').first()).toBeVisible()
  await git(page, '#/gun/2027-01-02/dosya/4?s=2')
  await expect(page.locator('#s2 [data-hazir]')).toBeVisible({ timeout: 15_000 })
  await git(page, '#/gun/2026-12-29')
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /A1 İlk konu/ })).toBeChecked()

  kayit.kapali = false
  await page.evaluate(() => void dispatchEvent(new Event('online')))
  await expect.poll(() => [...ortak.satir.keys()].map((a) => a.split(':')[0]).sort(), { timeout: 15_000 }).toEqual(['adim', 'not'])

  await git(page, '#/ayarlar')
  await b.getByRole('button', { name: /cihazdan sil/ }).click()
  await expect(b.getByText('✓ Cihazda')).toHaveCount(0)
})

test('yarım kalan indirme kaldığı yerden sürer', async ({ page }) => {
  const kayit = await sahteSunucu(page.context())
  await page.clock.setFixedTime('2026-12-27T09:00:00Z')
  await page.goto(site.adres)
  await gir(page)
  await page.getByRole('link', { name: 'Ayarlar' }).click()
  const b = bolum(page, 'İnternetsiz kullanım')
  await page.context().route('**/paketler/2027-01-02/4.pdf', (r) => r.abort())
  await b.getByRole('button', { name: '28 Aralık haftasını indir' }).click()
  await expect(b.getByRole('alert')).toContainText('hepsi inmedi')
  await page.context().unroute('**/paketler/2027-01-02/4.pdf')
  await b.getByRole('button', { name: '28 Aralık haftasını indir' }).click()
  await expect(b.getByText('✓ Cihazda')).toHaveCount(1)
  expect(new Set(kayit.inen).size).toBe(6)
  expect(kayit.inen).toHaveLength(6)
})

test('yedek: kayıtların ve raporların hepsi dosyada', async ({ page }, bilgi) => {
  test.skip(bilgi.project.name === 'iphone', 'iPhone paylaşım penceresi açar, dosya testte alınamaz')
  const ortak = ortakKur()
  const satir = (anahtar: string, deger: object) => ortak.satir.set(anahtar, { anahtar, deger, kullanici: KISILER[0]!.kullanici, zaman: '2026-12-28T10:00:00Z' })
  satir('adim:2026-12-28:A1', { t: true })
  satir(`not:2026-12-28:${KISILER[0]!.kullanici}`, { m: 'Işıklı not' })
  satir('rapor:2026-12-28:0123456789abcdef', { ad: 'r.pdf', sayfa: 3, boyut: 1, an: 1, kim: KISILER[0]!.kullanici, konu: [], zor: [], soru: [], tekrar: [], okunamayan: 0 })
  const pdf = ornekPdf(3)
  ortak.raporlar.set('2026-12-28/0123456789abcdef.pdf', pdf)
  await sahteSunucu(page.context(), { ortak })
  await page.goto(site.adres)
  await gir(page)
  await page.getByRole('link', { name: 'Ayarlar' }).click()
  const b = bolum(page, 'Yedek')
  await b.getByRole('button', { name: 'Yedek hazırla' }).click()
  const inen = page.waitForEvent('download')
  await b.getByRole('button', { name: /Yedeği kaydet/ }).click()
  const d = await inen
  expect(d.suggestedFilename()).toMatch(/^YMM yedek \d{4}-\d\d-\d\d\.zip$/)
  const z = unzipSync(new Uint8Array(await readFile(await d.path())))
  expect(Object.keys(z).sort()).toEqual(['kayitlar.json', 'raporlar/2026-12-28 0123456789abcdef.pdf'])
  expect(Buffer.from(z['raporlar/2026-12-28 0123456789abcdef.pdf']!).equals(pdf)).toBe(true)
  const j = JSON.parse(strFromU8(z['kayitlar.json']!))
  expect(j.kayitlar).toEqual(expect.arrayContaining([...ortak.satir.values()]))
  expect(j.kayitlar).toHaveLength(ortak.satir.size)
})

test('yeni sürüm yazılan notu bozmaz, yazı bitince gelir', async ({ page }, bilgi) => {
  test.skip(iphone(bilgi.project.name), 'servis çalışanı gerekir')
  await sahteSunucu(page.context(), { ortak: ortakKur() })
  await page.goto(site.adres)
  await gir(page)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true)
  await page.reload()
  await git(page, '#/gun/2026-12-28')
  let once = 0
  const surum = () => page.evaluate(() => performance.timeOrigin).catch(() => once)
  once = await surum()
  const not = page.getByLabel('Senin notun')
  await not.click()
  site.surum = 'deneme-2'
  await not.pressSequentially('Yarım kalan ', { delay: 20 })
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await not.pressSequentially('cümle bitti', { delay: 60 })
  expect(await surum()).toBe(once)
  await expect.poll(surum, { timeout: 15_000 }).not.toBe(once)
  await expect(page.getByLabel('Senin notun')).toHaveValue('Yarım kalan cümle bitti')
  await git(page, '#/ayarlar')
  await expect(page.getByText('Sürüm deneme-2')).toBeVisible()
})
