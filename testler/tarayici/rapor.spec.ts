import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import { DERLEME } from './hazirla'
import { gir, ortakKur, sahteSunucu, type Ortak } from './sahte'
import { sunucuAc } from './sunucu'

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())

const pdf = (ad: string) => `${DERLEME}/rapor/${ad}.pdf`
async function cihaz(browser: Browser, ayar: BrowserContextOptions, ortak: Ortak, sira = 0) {
  const c = await browser.newContext({ ...ayar, serviceWorkers: 'block' })
  const kayit = await sahteSunucu(c, { ortak, sira })
  const page = await c.newPage()
  await page.clock.setFixedTime('2026-12-28T13:30:00Z')
  await page.goto(site.adres)
  await gir(page)
  await expect(page.getByRole('heading', { name: /Yapılacaklar/ })).toBeVisible()
  return { page, kayit }
}
const yukle = (p: Page, ad: string) => p.locator('#rapor-yukle input[type=file]').setInputFiles(pdf(ad))
const dugme = (p: Page, name: string | RegExp) => p.getByRole('button', { name })
const ozet = (p: Page) => p.locator('.rapor')
const satir = (o: Ortak) => [...o.satir.keys()].filter((x) => x.startsWith('rapor:'))

test('düzgün rapor güne işlenir, diğer cihazda görünür ve açılır', async ({ browser, contextOptions }, bilgi) => {
  const ortak = ortakKur()
  const a = await cihaz(browser, contextOptions, ortak)
  const b = await cihaz(browser, contextOptions, ortak, 1)
  await expect.poll(() => ortak.bagli.size).toBe(2)
  await dugme(a.page, 'Raporu yükle').click()
  await expect(a.page.locator('#rapor-yukle')).toBeInViewport()
  await yukle(a.page, 'duzgun')
  await expect(a.page.getByText('Rapor 28 Aralık Pazartesi gününe yüklendi.')).toBeVisible()
  await expect(a.page.getByRole('checkbox', { name: /A1/ })).toBeChecked()
  await expect(a.page.getByRole('checkbox', { name: /A2/ })).not.toBeChecked()
  await expect(a.page.getByRole('checkbox', { name: /Gün sonu raporu/ })).toBeChecked()

  await expect(ozet(b.page)).toContainText('A1 A1 ✓ Çalışıldı', { timeout: 5000 })
  await expect(ozet(b.page)).toContainText('A2 A2 ◐ Kısmen')
  await expect(ozet(b.page)).toContainText('Uydurma istisnanın hangi yıldan başladığı ve bu yılın sınırının nasıl hesaplandığı sürekli karıştırıldı Anlaşılmadı')
  await expect(ozet(b.page)).toContainText('A2: 2025/2 soru 1 ✗ Yanlış')
  await expect(ozet(b.page)).toContainText('Deneme')
  await expect(ozet(b.page).locator('.uyari')).toHaveCount(0)
  await ozet(b.page).screenshot({ path: `test-results/rapor-${bilgi.project.name}.png` })
  expect(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  // Sunucudaki dosya yüklenenle aynı ve diğer cihazda açılıyor.
  const asil = readFileSync(pdf('duzgun'))
  const [yol, giden] = [...ortak.raporlar][0]!
  // Test aracı WebKit'te yüklenen dosyanın içeriğini göremiyor; orada yerine aslı konur.
  if (bilgi.project.name === 'iphone') ortak.raporlar.set(yol, asil)
  else expect(asil.includes(giden) && giden.length > asil.length - 3).toBe(true)
  await b.page.getByRole('link', { name: 'Raporu aç' }).click()
  await expect(b.page.locator('#s1 [data-hazir]')).toBeVisible({ timeout: 15_000 })
  await expect(b.page.getByText('Gün sonu raporu')).toBeVisible()
  await b.page.evaluate(() => void (location.hash = '#/ilerleme'))
  await expect(b.page.getByRole('link', { name: /28 Aralık Pazartesi, Birinci/ })).toContainText('1 zorlanılan, 2 soru')
})

test('yanlış günün raporu sorulur, doğru güne yüklenir', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const { page } = await cihaz(browser, contextOptions, ortak)
  await yukle(page, 'ertesi')
  await expect(page.getByText('Bu rapor 29 Aralık tarihli, açık olan gün 28 Aralık Pazartesi.')).toBeVisible()
  expect([satir(ortak).length, ortak.raporlar.size]).toEqual([0, 0])
  await dugme(page, 'Vazgeç').click()
  await yukle(page, 'ertesi')
  await dugme(page, '29 Aralık Salı gününe yükle').first().click()
  await expect(page.getByText('Rapor 29 Aralık Salı gününe yüklendi.')).toBeVisible()
  expect(satir(ortak)[0]).toMatch(/^rapor:2026-12-29:/)
  await expect(ozet(page)).toHaveCount(0)
  await page.getByRole('link', { name: 'O güne git' }).click()
  await expect(ozet(page)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /A1/ })).toBeChecked()
})

test('taranmış rapor saklanır, bilgiler elle girilir; yeniden yükleme düzeltmeyi silmez', async ({ browser, contextOptions }, bilgi) => {
  const ortak = ortakKur()
  const { page } = await cihaz(browser, contextOptions, ortak)
  await yukle(page, 'taranmis')
  await expect(page.getByText('Kayıt satırları okunamadı, PDF saklandı.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /A1/ })).not.toBeChecked()
  await dugme(page, 'Bilgileri elle gir').click()
  await page.getByLabel('A1 durumu').selectOption('calisildi')
  await dugme(page, 'Zorlanılan yer ekle').click()
  await page.getByLabel('Zorlanılan nokta').fill('Elle yazılan nokta')
  await dugme(page, 'Soru ekle').click()
  await dugme(page, 'Tekrar maddesi ekle').click()
  await page.getByLabel('Tekrar edilecek madde').fill('Elle madde')
  await ozet(page).screenshot({ path: `test-results/rapor-elle-${bilgi.project.name}.png` })
  await dugme(page, 'Kaydet').click()
  await expect(ozet(page)).toContainText('Elle yazılan nokta')
  await expect(ozet(page)).toContainText('bilgiler elle düzeltildi')
  // Boş bırakılan soru satırı kaydedilmez.
  await expect(ozet(page)).not.toContainText('Çözülen sorular')
  await expect(page.getByRole('checkbox', { name: /A1/ })).toBeChecked()
  await yukle(page, 'taranmis')
  await expect(page.getByText('gününe yüklendi.')).toBeVisible()
  await expect(ozet(page)).toHaveCount(1)
  await expect(ozet(page)).toContainText('Elle madde')
})

test('satırsız, yarım ve PDF olmayan dosya', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const { page } = await cihaz(browser, contextOptions, ortak)
  await yukle(page, 'bozuk')
  await expect(page.getByText('Bu dosya PDF olarak açılamadı.')).toBeVisible()
  expect(ortak.raporlar.size).toBe(0)
  await yukle(page, 'yarim')
  await expect(ozet(page)).toContainText('2 kayıt satırı alınamadı')
  await expect(ozet(page)).toContainText('A2 A2 Raporda yok')
  await yukle(page, 'satirsiz')
  await expect(ozet(page)).toHaveCount(2)
  for (const kalan of [1, 0]) {
    await dugme(page, 'Kaldır').first().click()
    await page.locator('.rapor .uyari').getByRole('button', { name: 'Kaldır' }).click()
    await expect(ozet(page)).toHaveCount(kalan)
  }
  await expect(page.getByRole('checkbox', { name: /Gün sonu raporu/ })).not.toBeChecked()
  // Kaldırılan rapor yeniden yüklenebilir.
  await yukle(page, 'yarim')
  await expect(ozet(page)).toHaveCount(1)
})

test('internet yokken yükleme kaybolmaz, yeniden denenir', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const { page, kayit } = await cihaz(browser, contextOptions, ortak)
  kayit.kapali = true
  await yukle(page, 'duzgun')
  await expect(page.getByText('Rapor yüklenemedi.')).toBeVisible({ timeout: 15_000 })
  await expect(ozet(page)).toHaveCount(0)
  kayit.kapali = false
  await dugme(page, 'Yeniden dene').click()
  await expect(ozet(page)).toContainText('✓ Çalışıldı')
  expect(ortak.raporlar.size).toBe(1)
})

test('cihazın saati geriyken süresi dolan oturum kendiliğinden yenilenir', async ({ browser, contextOptions }) => {
  const ortak = ortakKur()
  const { page, kayit } = await cihaz(browser, contextOptions, ortak)
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
  // Uygulama oturumu geçerli sanıyor, sunucu ise süresi doldu diyor.
  kayit.dolmus = true
  await yukle(page, 'duzgun')
  await expect(page.getByText('Rapor 28 Aralık Pazartesi gününe yüklendi.')).toBeVisible()
  expect(satir(ortak)).toHaveLength(1)
  kayit.dolmus = true
  await dugme(page, /Günün dosyalarını indir/).click()
  await expect.poll(() => kayit.inen.length).toBe(2)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(kayit.yenileme).toBe(2)
})
