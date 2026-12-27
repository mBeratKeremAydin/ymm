import { expect, test } from '@playwright/test'
import { ornekIcerik } from './ornek'
import { gir, ortakKur, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())
test.use({ serviceWorkers: 'block' })

const ara = [
  { id: 'A2026-1#2', tur: 'soru', ders: 'A', konular: ['A1'], yil: 2026, baslik: '2026/1', parca: 'Uydurma ışıklı soru', hedef: null },
  { id: 'B2025-2#1.a', tur: 'soru', ders: 'B', konular: ['A2'], yil: 2025, baslik: '2025/2', parca: 'Başka ışık sorusu', hedef: null },
  { id: '2026-12-28/1/2', tur: 'sayfa', ders: 'A', konular: ['A1'], yil: null, baslik: 'Uydurma not', parca: 'Işık üzerine sayfa', hedef: { gun: '2026-12-28', no: 1, sayfa: 2 } },
]

test('arama: harf farkı, süzgeç, sayfayı açma, geri dönünce sonuçlar durur', async ({ page }, bilgi) => {
  const kayit = await sahteSunucu(page.context(), { icerik: { ...ornekIcerik(), ara } })
  await page.goto(site.adres)
  await gir(page)
  await page.getByRole('link', { name: 'Ara', exact: true }).click()
  const kutu = page.getByRole('searchbox')
  await kutu.fill('ISIK')
  const bolum = (ad: string) => page.getByRole('region', { name: ad })
  await expect(bolum('Çıkmış sorular').locator('li')).toHaveCount(2)
  await expect(bolum('Not ve kanun sayfaları').locator('li')).toHaveCount(1)
  await page.screenshot({ path: `test-results/ara-${bilgi.project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.getByLabel('Sınav yılı').selectOption('2025')
  await expect(bolum('Çıkmış sorular').locator('li')).toHaveCount(1)
  await expect(bolum('Not ve kanun sayfaları')).toHaveCount(0)
  await page.getByLabel('Sınav yılı').selectOption('')
  await bolum('Not ve kanun sayfaları').getByRole('link').click()
  await expect(page.locator('#s2 [data-hazir]')).toBeVisible({ timeout: 15_000 })
  const once = kayit.arama
  await page.getByRole('link', { name: 'Aramaya dön' }).click()
  await expect(kutu).toHaveValue('ISIK')
  await expect(bolum('Not ve kanun sayfaları').locator('li')).toHaveCount(1)
  expect(kayit.arama).toBe(once)

  await kutu.fill('A2')
  await bolum('Konular').getByRole('link').click()
  await expect(page.locator('#konu-A2')).toHaveAttribute('open', '')
  await expect(page.locator('#konu-A2')).toBeInViewport()
  await expect(page.locator('#konu-A1')).not.toHaveAttribute('open', '')
})

test('bulunamayan kelime ve internetsiz arama', async ({ page }) => {
  const kayit = await sahteSunucu(page.context(), { icerik: { ...ornekIcerik(), ara } })
  await page.goto(site.adres)
  await gir(page)
  await page.getByRole('link', { name: 'Ara', exact: true }).click()
  await page.getByRole('searchbox').fill('yokboylebirsey')
  await expect(page.getByText('Sonuç bulunamadı.')).toBeVisible()
  kayit.kapali = true
  await page.getByRole('searchbox').fill('alt başlık')
  await expect(page.getByRole('region', { name: 'Konular' }).locator('li')).toHaveCount(2)
  await expect(page.getByText('Sorularda ve dosyalarda aranamadı')).toBeVisible({ timeout: 20_000 })
  kayit.kapali = false
  await page.getByRole('button', { name: 'Yeniden dene' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('soru işareti: günde, aramada ve ilerlemede aynı', async ({ page }, bilgi) => {
  const ortak = ortakKur()
  await sahteSunucu(page.context(), { ortak, icerik: { ...ornekIcerik(), ara } })
  await page.goto(site.adres)
  await gir(page)
  await page.evaluate(() => void (location.hash = '#/gun/2026-12-28'))
  await page.locator('.soru-grubu summary').first().click()
  await page.getByLabel('2026/1, soru 2 durumu').selectOption('zorlandim')
  await expect(page.locator('.soru-grubu summary').first()).toContainText('1 işaretli')
  await page.locator('.soru-grubu summary').nth(1).click()
  await page.getByLabel('Kurs sorusu 6 durumu').selectOption('yaptim')
  await expect.poll(() => [...ortak.satir.entries()].filter(([a]) => a.startsWith('soru:')).map(([a, s]) => [a, s.deger])).toEqual([['soru:A2026-1#2', { d: 'zorlandim' }], ['soru:K-A2-6', { d: 'yaptim' }]])
  await page.locator('.soru-grubu').first().screenshot({ path: `test-results/soru-${bilgi.project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.getByRole('link', { name: 'Ara', exact: true }).click()
  await page.getByLabel('Soru durumu').selectOption('zorlandim')
  const sorular = page.getByRole('region', { name: 'Çıkmış sorular' })
  await expect(sorular.locator('li')).toHaveCount(1)
  await sorular.getByRole('combobox').selectOption('')
  await expect(page.getByText('Bu seçime uyan soru yok.')).toBeVisible()
  await page.getByRole('link', { name: 'İlerleme' }).click()
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Çıkmış sorular' }) }).locator('li').first()).toContainText('1/2 soru')
})
