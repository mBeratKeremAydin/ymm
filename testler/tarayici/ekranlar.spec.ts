import { expect, test, type Page } from '@playwright/test'
import { ornekIcerik } from './ornek'
import { gir, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

test.use({ serviceWorkers: 'block' })
let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())

async function ac(page: Page, an: string, secenek = {}) {
  await page.clock.setFixedTime(an)
  const kayit = await sahteSunucu(page.context(), secenek)
  await page.goto(site.adres)
  await gir(page)
  await expect(page.getByRole('link', { name: 'Plan' })).toBeVisible()
  return kayit
}
const tasmaz = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test('bugünün dersi açılışta önde', async ({ page }) => {
  await ac(page, '2026-12-28T06:00:00Z')
  await expect(page.locator('.bant')).toContainText('Bugün')
  await expect(page.getByRole('heading', { name: 'Birinci Ders' })).toBeInViewport()
  await expect(page.getByText('28 Aralık 2026 Pazartesi')).toBeVisible()
  await expect(page.getByText('Sınava 103 gün')).toBeVisible()
  await page.locator('.konu > summary').first().click()
  await tasmaz(page)
})

test('program başlamadan, tatilde, hafta sonunda ve bitince doğru ekran', async ({ page }) => {
  await ac(page, '2026-12-27T09:00:00Z')
  await expect(page.getByText('Bugün çalışma yok.')).toBeVisible()
  await expect(page.locator('.bant')).toContainText('Yarın')
  for (const [an, yazi] of [['2027-01-01', 'Yılbaşı tatili.'], ['2027-01-03', 'Bu hafta sonu, isteğe bağlı'], ['2027-04-09', 'Son bakış'], ['2027-04-10', 'Program tamamlandı']] as const) {
    await page.clock.setFixedTime(`${an}T09:00:00Z`)
    await page.reload()
    await expect(page.getByText(yazi)).toBeVisible()
  }
})

test('gün içinden kaynağa gidilir, doğru sayfa açılır, geri dönülür', async ({ page }) => {
  const kayit = await ac(page, '2026-12-28T06:00:00Z')
  await page.getByRole('link', { name: /Birinci kaynak/ }).click()
  await expect(page.locator('.sayfa-no')).toHaveText('2/3')
  await expect(page.locator('#s2 [data-hazir] canvas')).toBeInViewport()
  await page.getByRole('button', { name: 'Büyüt' }).click()
  await expect(page.locator('.sayfa-no')).toHaveText('2/3')
  await page.getByRole('link', { name: 'Güne dön' }).click()
  await page.getByText('5 soru').or(page.locator('.soru-grubu summary')).first().click()
  await page.getByRole('link', { name: '2026/1, soru 2' }).click()
  await expect(page.locator('.sayfa-no')).toHaveText('3/3')
  await page.goBack()
  await page.getByRole('link', { name: /Birinci kaynak/ }).click()
  await expect(page.locator('#s2 [data-hazir]')).toBeVisible()
  // Aynı dosya ikinci kez sunucudan istenmez.
  expect(kayit.inen).toEqual(['2026-12-28/1.pdf', '2026-12-28/4.pdf'])
})

test('gün başı ve gün sonu promptları kopyalanır', async ({ page, context }, bilgi) => {
  if (bilgi.project.name !== 'iphone') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await ac(page, '2026-12-28T06:00:00Z')
  for (const [ad, metin] of [['Gün başı', 'Başlangıç 2026-12-28'], ['Gün sonu', 'Rapor isteği 2026-12-28']]) {
    await page.getByRole('button', { name: `${ad} promptunu kopyala` }).click()
    await expect(page.getByRole('button', { name: `${ad} promptunu kopyala` })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Kopyalandı' }).first()).toBeVisible()
    if (bilgi.project.name !== 'iphone') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(metin)
  }
})

test('günün dosyaları bilgisayara adlarıyla iner', async ({ page }, bilgi) => {
  test.skip(bilgi.project.name !== 'masaustu')
  await ac(page, '2026-12-28T06:00:00Z')
  const inen: string[] = []
  page.on('download', (d) => void inen.push(d.suggestedFilename()))
  await page.getByRole('button', { name: /Günün dosyalarını indir/ }).click()
  await expect.poll(() => inen).toEqual(['2026-12-28 - 1 Ön Bilgi.pdf', '2026-12-28 - 4 Sorular.pdf'])
})

test('plan: takvim, liste, ders süzgeci', async ({ page }, bilgi) => {
  await ac(page, '2026-12-28T06:00:00Z')
  await page.getByRole('link', { name: 'Plan' }).click()
  await expect(page.getByRole('link', { name: '2 Ocak Cumartesi, Genel tekrar: Birinci Ders' })).toBeVisible()
  await tasmaz(page)
  await page.screenshot({ path: `test-results/plan-${bilgi.project.name}.png` })
  await page.getByRole('button', { name: 'Liste' }).click()
  await expect(page.locator('[data-tarih]')).toHaveCount(6)
  await page.getByLabel('Ders').selectOption('B')
  await expect(page.locator('[data-tarih]')).toHaveCount(2)
  await page.locator('[data-tarih="2027-01-04"] a').click()
  await expect(page.getByRole('heading', { name: 'İkinci Ders' })).toBeVisible()
  await page.getByRole('link', { name: '← Önceki gün' }).click()
  await expect(page.getByRole('heading', { name: 'Genel tekrar: Birinci Ders' })).toBeVisible()
})

test('içerik değişince yenisi gelir, bağlantı yokken eldeki gösterilir', async ({ page }) => {
  const kayit = await ac(page, '2026-12-28T06:00:00Z')
  const yeni = ornekIcerik('iki')
  yeni.gun[0]!.ders_adi = 'Değişen Ders'
  Object.assign(kayit.icerik, yeni)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Değişen Ders' })).toBeVisible()
  kayit.kapali = true
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Değişen Ders' })).toBeVisible()
  // Oturumun süresi bağlantı yokken dolsa da çıkış yapılmış sayılmaz.
  await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('ymm-oturum')!)
    localStorage.setItem('ymm-oturum', JSON.stringify({ ...o, expires_at: 1 }))
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Değişen Ders' })).toBeVisible({ timeout: 25_000 })
})

test('çıkınca ders içeriği cihazda kalmaz', async ({ page }) => {
  await ac(page, '2026-12-28T06:00:00Z')
  await page.getByRole('link', { name: /Birinci kaynak/ }).click()
  await expect(page.locator('.sayfa-no')).toHaveText('2/3')
  await page.goto(`${site.adres}#/ayarlar`)
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Çıkış yap' }).click()])
  await expect(page.getByLabel('Kullanıcı adı')).toBeVisible()
  const kalan = () => page.evaluate(async () => {
    const d = await new Promise<IDBDatabase>((r) => { const i = indexedDB.open('ymm'); i.onsuccess = () => r(i.result) })
    const n = await new Promise<number>((r) => { const i = d.transaction('kayit').objectStore('kayit').count(); i.onsuccess = () => r(i.result) })
    d.close()
    return [n, (await caches.keys()).includes('ymm-paketler')]
  })
  await expect.poll(kalan).toEqual([0, false])
  await page.waitForTimeout(1000)
  expect(await kalan()).toEqual([0, false])
  await page.reload()
  await expect(page.getByLabel('Kullanıcı adı')).toBeVisible()
})

test('telefonda dosyalar kaydedilir ya da paylaşılır', async ({ page }, bilgi) => {
  test.skip(bilgi.project.name === 'masaustu')
  await page.addInitScript(() => {
    Object.assign(navigator, { canShare: () => true, share: async (v: ShareData) => void ((window as { paylasilan?: number }).paylasilan = v.files!.length) })
  })
  await ac(page, '2026-12-28T06:00:00Z')
  await page.getByRole('button', { name: /Günün dosyalarını indir/ }).click()
  await page.getByRole('button', { name: 'Dosyaları paylaş' }).click()
  await expect.poll(() => page.evaluate(() => (window as { paylasilan?: number }).paylasilan)).toBe(2)
  const kaydet = page.getByRole('button', { name: 'Telefona kaydet' })
  if (bilgi.project.name === 'iphone') {
    await expect(kaydet).toHaveCount(0)
    return expect(page.getByText('Dosyalar’a Kaydet')).toBeVisible()
  }
  const inen: string[] = []
  page.on('download', (d) => inen.push(d.suggestedFilename()))
  await kaydet.click()
  await expect.poll(() => inen).toEqual(['2026-12-28 - 1 Ön Bilgi.pdf', '2026-12-28 - 4 Sorular.pdf'])
  await expect(page.getByText('İndirilenler klasöründe')).toBeVisible()
  await page.locator('#dosyalar').evaluate((e) => e.scrollIntoView())
  await page.screenshot({ path: 'test-results/kaydet-android.png' })
})

test('dosyalar çalışılacak ve gerekince bakılacak diye ayrılır', async ({ page }, bilgi) => {
  const icerik = ornekIcerik()
  const dosya = (no: number) => ({ no, ad: `Dosya ${no}`, sayfa: 3, boyut: 1000 })
  icerik.gun[0]!.dosyalar = [1, 2, 3, 4, 5, 6, 7].map(dosya)
  await ac(page, '2026-12-28T06:00:00Z', { icerik })
  const bolum = page.getByRole('region', { name: 'Günün dosyaları' })
  await expect(bolum.getByRole('heading', { level: 3 })).toHaveText(['Bugün çalışılacak', 'Gerekince bakılacak'])
  await expect(bolum.locator('ul').first().locator('a > span')).toHaveText(['1. Dosya 1', '2. Dosya 2', '4. Dosya 4'])
  await expect(bolum.locator('ul').last().locator('a > span')).toHaveText(['3. Dosya 3', '5. Dosya 5', '6. Dosya 6', '7. Dosya 7'])
  await tasmaz(page)
  await bolum.screenshot({ path: `test-results/gruplar-${bilgi.project.name}.png` })
})
