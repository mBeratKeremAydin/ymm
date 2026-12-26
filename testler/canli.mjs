// Yayındaki sitenin hızlı kontrolü: node testler/canli.mjs <görüntü klasörü>
import { chromium, devices, webkit } from '@playwright/test'
const adres = 'https://mberatkeremaydin.github.io/ymm/'
const klasor = process.argv[2] ?? 'test-results'
const dene = async (ad, tarayici, secenek) => {
  const b = await tarayici.launch()
  const s = await (await b.newContext(secenek)).newPage()
  const hata = []
  s.on('pageerror', (e) => hata.push(e.message))
  s.on('response', (y) => y.status() >= 400 && hata.push(`${y.status()} ${y.url()}`))
  await s.goto(adres, { waitUntil: 'networkidle' })
  const sw = await s.evaluate(async () => Boolean((await navigator.serviceWorker.ready).active))
  await s.screenshot({ path: `${klasor}/canli-${ad}.png` })
  console.log(ad, 'sw', sw, await s.locator('footer').innerText(), 'hata', hata)
  await b.close()
}
await Promise.all([
  dene('iphone', webkit, devices['iPhone 15']),
  dene('android-koyu', chromium, { ...devices['Pixel 7'], colorScheme: 'dark' }),
  dene('masaustu', chromium, { viewport: { width: 1280, height: 800 } }),
])
