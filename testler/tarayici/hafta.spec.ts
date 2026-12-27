import { expect, test } from '@playwright/test'
import { ornekIcerik, ornekPdf } from './ornek'
import { gir, KISILER, ortakKur, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())
test.use({ serviceWorkers: 'block' })

test('cumartesi: raporlar toplanır, eksik gün yazar, kampta ve ilerlemede görünür', async ({ page }, bilgi) => {
  const ortak = ortakKur()
  const id = '0123456789abcdef'
  const yaz = (anahtar: string, deger: object) => ortak.satir.set(anahtar, { anahtar, deger, kullanici: KISILER[0]!.kullanici, zaman: '2026-12-28T14:00:00Z' })
  yaz(`rapor:2026-12-28:${id}`, {
    konu: [{ kod: 'A1', durum: 'calisildi' }], zor: [{ kod: 'A1', nokta: 'Kolay gelen', anlasildi: 'evet' }, { kod: 'A2', nokta: 'Zor gelen', anlasildi: 'hayir' }],
    soru: [{ kod: 'A1', soru: '2026/1 soru 2', sonuc: 'yanlis' }], tekrar: [{ kod: 'A1', madde: 'Tekrar maddesi' }],
    ad: 'x.pdf', sayfa: 1, boyut: 1000, an: 1, kim: KISILER[0]!.kullanici, okunamayan: 0,
  })
  yaz('adim:2026-12-28:A1', { t: true })
  ortak.raporlar.set(`2026-12-28/${id}.pdf`, ornekPdf(1))
  const icerik = ornekIcerik()
  icerik.gun.find((g) => g.tarih === '2027-01-02')!.gun_basi_promptu = 'Uydurma kalıp\n\n{ZOR}\n\nEksik günler\n{RAPORSUZ}'
  const kayit = await sahteSunucu(page.context(), { ortak, icerik })
  await page.addInitScript(() => {
    // Paylaşım penceresi testte açılamaz; bilgisayardaki gibi indirilir.
    Object.defineProperty(navigator, 'canShare', { value: () => false })
  })
  await page.clock.setFixedTime('2027-01-02T07:00:00Z')
  await page.goto(site.adres)
  await gir(page)
  const ozet = page.getByRole('region', { name: 'Haftanın özeti' })
  await expect(ozet).toContainText('2 ders gününün 1 tanesinde rapor var.')
  await expect(ozet.locator('.uyari')).toContainText('Raporu eksik: 29 Aralık Salı')
  await expect(ozet.locator('ul').first().locator('li')).toHaveText([/A2: Zor gelen Anlaşılmadı, 28 Aralık/, /A1: Kolay gelen Anlaşıldı/])
  await expect(ozet).toContainText('2026/1 soru 2 ✗ Yanlış')
  await expect(ozet).toContainText('Tekrar maddesi')
  await expect(ozet.locator('ul').last().locator('li')).toHaveCount(3)
  await ozet.screenshot({ path: `test-results/hafta-${bilgi.project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await expect(page.locator('.prompt pre').first()).toHaveText('Uydurma kalıp\n\n- A2: Zor gelen (anlaşılmadı)\n- A1: Kolay gelen (sonunda anlaşıldı)\n\nEksik günler\n- 29 Aralık Salı: A1, A2')
  const inen: string[] = []
  page.on('download', (d) => inen.push(d.suggestedFilename()))
  await page.getByRole('button', { name: /Dosyaları ve raporları indir/ }).click()
  await expect.poll(() => inen.filter((x) => x.startsWith('2026-12-28')).length).toBe(1)
  expect(kayit.inen).toHaveLength(2)

  await page.evaluate(() => void (location.hash = '#/gun/2027-04-09'))
  await expect(page.getByRole('region', { name: 'Daha önce zorlanılanlar' })).toContainText('A2: Zor gelen Anlaşılmadı')
  await page.getByRole('link', { name: 'İlerleme' }).click()
  await expect(page.getByRole('heading', { name: 'Zorlanılan konular (2)' })).toBeVisible()
  await page.locator('.soru-grubu').first().click()
  await page.screenshot({ path: `test-results/zorlanilan-${bilgi.project.name}.png`, fullPage: true })
})

test('raporsuz hafta ve kalıp yokken prompt bölümü görünmez', async ({ page }) => {
  await sahteSunucu(page.context())
  await page.clock.setFixedTime('2027-01-02T07:00:00Z')
  await page.goto(site.adres)
  await gir(page)
  await expect(page.getByRole('region', { name: 'Haftanın özeti' })).toContainText('2 ders gününün 0 tanesinde rapor var.')
  await expect(page.getByText('Tekrara başlarken')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Günün dosyalarını indir/ })).toBeVisible()
})
