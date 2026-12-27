import { expect, test } from '@playwright/test'
import { gir, KISILER, ortakKur, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())
test.use({ serviceWorkers: 'block' })

for (const [sira, ad] of [[0, 'çalışan'], [1, 'takipçi']] as const)
  test(`bildirim türleri: ${ad}`, async ({ page }, bilgi) => {
    const ortak = ortakKur()
    await sahteSunucu(page.context(), { ortak, sira })
    await page.goto(site.adres)
    await gir(page)
    await page.getByRole('link', { name: 'Ayarlar' }).click()
    const kutular = page.locator('section', { has: page.locator('#bildirim') }).getByRole('checkbox')
    await expect(kutular).toHaveCount(sira ? 2 : 4)
    if (!sira) await expect(page.getByText('Ders hatırlatması, ders günlerinde 09.30')).toBeVisible()
    await kutular.first().uncheck()
    const anahtar = `ayar:bildirim:${KISILER[sira]!.kullanici}`
    await expect.poll(() => ortak.satir.get(anahtar)?.deger).toEqual({ [sira ? 'haber' : 'ders']: false })
    await page.screenshot({ path: `test-results/bildirim-ayar-${sira}-${bilgi.project.name}.png`, fullPage: true })
    await page.reload()
    await expect(kutular.first()).not.toBeChecked()
  })

test('cumartesi sorusu: cevap kaydedilir, değiştirilebilir', async ({ page }) => {
  const ortak = ortakKur()
  await page.clock.setFixedTime('2027-01-02T07:00:00Z')
  await sahteSunucu(page.context(), { ortak })
  await page.goto(site.adres)
  await gir(page)
  const soru = page.getByRole('region', { name: 'Genel tekrar sorusu' })
  await soru.getByRole('button', { name: 'Bu hafta geç' }).click()
  await expect(soru).toContainText('Bu hafta genel tekrar yapılmayacak.')
  await expect.poll(() => ortak.satir.get('tekrar:2027-01-02')?.deger).toEqual({ c: 'hayir' })
  await soru.getByRole('button', { name: 'Cevabı değiştir' }).click()
  await soru.getByRole('button', { name: 'Evet, yapılacak' }).click()
  await expect(soru).toContainText('Bu hafta genel tekrar yapılacak.')
  await page.getByRole('checkbox', { name: 'Hafta tekrarı' }).check()
  await expect(soru).toHaveCount(0)
})

for (const [sira, adet] of [[0, 1], [1, 2]] as const)
  test(`önemli tarihler: ${sira ? 'takipçi' : 'çalışan'}`, async ({ page }, bilgi) => {
    const ortak = ortakKur()
    await page.clock.setFixedTime('2027-02-08T07:00:00Z')
    await sahteSunucu(page.context(), { ortak, sira })
    await page.goto(site.adres)
    await gir(page)
    const uyari = page.getByRole('region', { name: 'Nisan sınavı başvurusu' })
    await expect(uyari).toContainText('Son gün 10 Şubat, 2 gün kaldı.')
    await expect(page.getByRole('region', { name: '2027 tutarları' })).toHaveCount(sira)
    await page.screenshot({ path: `test-results/tarih-${sira}-${bilgi.project.name}.png` })
    await uyari.getByRole('button', { name: 'Yapıldı' }).click()
    await expect(uyari).toHaveCount(0)
    await expect.poll(() => ortak.satir.get('tarih:basvuru')?.deger).toEqual({ t: true })
    // Yanlışlıkla basıldıysa Ayarlar'dan geri alınır.
    await page.getByRole('link', { name: 'Ayarlar' }).click()
    const liste = page.getByRole('region', { name: 'Önemli tarihler' }).getByRole('checkbox')
    await expect(liste).toHaveCount(adet)
    await liste.first().uncheck()
    await page.getByRole('link', { name: 'Bugün' }).click()
    await expect(uyari).toBeVisible()
  })
