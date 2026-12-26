import { expect, test as temel, type Page } from '@playwright/test'
import { sunucuAc } from './sunucu'

const test = temel.extend<{ site: Awaited<ReturnType<typeof sunucuAc>> }>({
  site: async ({}, use) => {
    const s = await sunucuAc()
    await use(s)
    await s.kapat()
  },
})

const swHazir = (sayfa: Page) => expect.poll(() => sayfa.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true)
const oneGel = (sayfa: Page) => sayfa.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

test('sayfa taşmadan ve hatasız açılır', async ({ page, site }, bilgi) => {
  const hatalar: string[] = []
  page.on('pageerror', (e) => hatalar.push(e.message))
  await page.goto(site.adres)
  await expect(page.getByRole('heading', { name: 'YMM Çalışma' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (bilgi.project.name === 'iphone') await expect(page.getByText('Ana Ekrana Ekle')).toBeVisible()
  await page.screenshot({ path: `test-results/kabuk-${bilgi.project.name}.png`, fullPage: true })
  expect(hatalar).toEqual([])
})

test('yeni sürüm kendiliğinden gelir', async ({ page, site }) => {
  await page.goto(site.adres)
  await swHazir(page)
  await expect(page.getByText('Sürüm deneme-1')).toBeVisible()
  await page.reload()
  site.surum = 'deneme-2'
  await oneGel(page)
  await expect(page.getByText('Sürüm deneme-2')).toBeVisible({ timeout: 15_000 })
})

test('sunucu yokken de açılır', async ({ page, site }) => {
  await page.goto(site.adres)
  await swHazir(page)
  await site.kapat()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'YMM Çalışma' })).toBeVisible()
})
