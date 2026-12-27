import { expect, test } from '@playwright/test'
import { gir, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

// Hizmet çalışanı açıkken WebKit, sahte sunucuya giden istekleri yakalatmıyor.
test.use({ serviceWorkers: 'block' })

let site: Awaited<ReturnType<typeof sunucuAc>>
test.beforeEach(async () => void (site = await sunucuAc()))
test.afterEach(() => site.kapat())

test.beforeEach(({ page }) => page.clock.setFixedTime('2026-12-28T06:00:00Z'))

test('yanlış şifre anlatılır, doğru şifre girer, oturum kalır, çıkış çalışır', async ({ page }, bilgi) => {
  await sahteSunucu(page.context())
  await page.goto(site.adres)
  await gir(page, 'yanlis')
  await expect(page.getByRole('alert')).toHaveText('E-posta ya da şifre yanlış.')
  await page.screenshot({ path: `test-results/giris-${bilgi.project.name}.png`, fullPage: true })
  await gir(page)
  await expect(page.getByRole('heading', { name: 'Birinci Ders' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Birinci Ders' })).toBeVisible()
  await page.screenshot({ path: `test-results/ic-${bilgi.project.name}.png`, fullPage: true })
  await page.getByRole('link', { name: 'Ayarlar' }).click()
  await page.getByRole('button', { name: 'Çıkış yap' }).click()
  await expect(page.getByLabel('E-posta')).toBeVisible()
})

test('üye olmayan hesap içeri giremez', async ({ page }) => {
  await sahteSunucu(page.context(), { uye: false })
  await page.goto(site.adres)
  await gir(page)
  await expect(page.getByRole('alert')).toHaveText('Bu hesap uygulamaya eklenmemiş.')
  await expect(page.getByRole('link', { name: 'Plan' })).toHaveCount(0)
})
