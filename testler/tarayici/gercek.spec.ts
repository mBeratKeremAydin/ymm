// Gerçek içerikle deneme: yalnız kaynak klasörün bulunduğu bilgisayarda çalışır, sunucuya dokunmaz.
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { SahteIcerik } from './ornek'
import { gir, sahteSunucu } from './sahte'
import { sunucuAc } from './sunucu'

test.use({ serviceWorkers: 'block' })
test.describe.configure({ timeout: 110_000 })

interface Gun { tarih: string; tur: string; dosyalar: { no: number; sayfa: number }[]; [k: string]: unknown }

async function hazirla() {
  // @ts-expect-error düz JavaScript modülü
  const { icerikHazirla } = await import('../../araclar/icerik.mjs')
  const h = icerikHazirla()
  const yol = new Map<string, string>(h.dosyalar.map((d: { satir: { yol: string }; yerel: string }) => [d.satir.yol, d.yerel]))
  return {
    gun: h.gunler.map((g: { veri: object }) => g.veri),
    konu: h.konular.map((k: { veri: object }) => k.veri),
    genel: Object.fromEntries(h.genel.map((g: { ad: string; veri: object }) => [g.ad, g.veri])),
    pdf: (y: string) => readFileSync(yol.get(y)!),
  } as Omit<SahteIcerik, 'gun'> & { gun: Gun[] }
}

test.beforeEach(({}, bilgi) => test.skip(!existsSync('yerel/notrle.json') || bilgi.project.name === 'android'))

test('bütün günler açılır, bütün bağlar var olan sayfaya gider', async ({ page }, bilgi) => {
  const icerik = await hazirla()
  const hatalar: string[] = []
  page.on('console', (m) => m.type() === 'error' && hatalar.push(m.text()))
  const site = await sunucuAc()
  await page.clock.setFixedTime('2026-12-28T06:00:00Z')
  await sahteSunucu(page.context(), { icerik })
  await page.goto(site.adres)
  await gir(page)
  await expect(page.locator('.bant')).toBeVisible()
  await page.screenshot({ path: `test-results/gercek-bugun-${bilgi.project.name}.png`, fullPage: true })
  const gunler = icerik.gun.filter((g) => g.tur !== 'tatil')
  expect(gunler).toHaveLength(83)
  let bag = 0
  for (const g of gunler) {
    await page.evaluate((t) => void (location.hash = `#/gun/${t}`), g.tarih)
    await page.waitForFunction((y) => document.querySelector(`.dosyalar a[href^="#/gun/${y}/"]`), g.tarih)
    const s = await page.evaluate(() => ({
      baglar: [...document.querySelectorAll<HTMLAnchorElement>('main a[href*="/dosya/"]')].map((a) => a.getAttribute('href')!),
      promptlar: [...document.querySelectorAll('.prompt pre')].map((p) => p.textContent),
      konu: document.querySelectorAll('.konu').length,
      icsiz: document.querySelectorAll('.konu:not(:has(.konu-ic))').length,
      tasma: document.documentElement.scrollWidth > innerWidth,
    }))
    expect(s, g.tarih).toMatchObject({ konu: (g.konular as unknown[]).length, icsiz: 0, tasma: false })
    if (g.tur === 'haftasonu') {
      expect(s.promptlar, g.tarih).toHaveLength(1)
      expect(s.promptlar[0], g.tarih).not.toMatch(/[{}]|undefined/)
      expect(s.promptlar[0]!.length, g.tarih).toBeGreaterThan(500)
    } else expect(s.promptlar, g.tarih).toEqual([g.gun_basi_promptu, g.gun_sonu_promptu])
    const beklenen = ['dosyalar', 'kaynaklar', 'sorular', 'kurs_sorulari'].reduce((a, k) => a + ((g[k] as unknown[])?.length ?? 0), 0)
    expect(s.baglar.length, g.tarih).toBe(beklenen)
    for (const b of s.baglar) {
      const m = /^#\/gun\/([\d-]+)\/dosya\/(\d+)(?:\?s=(\d+))?$/.exec(b)!
      const d = g.dosyalar.find((x) => x.no === Number(m[2]))
      expect(m[1] === g.tarih && d && Number(m[3] ?? 1) <= d.sayfa, `${g.tarih} ${b}`).toBe(true)
      bag++
    }
  }
  console.log(`${bilgi.project.name}: ${gunler.length} gün, ${bag} bağ`)
  await page.evaluate(() => void (location.hash = '#/plan'))
  await page.screenshot({ path: `test-results/gercek-plan-${bilgi.project.name}.png`, fullPage: true })
  expect(hatalar.filter((h) => !h.includes('Service Worker'))).toEqual([])
  await site.kapat()
})

test('taranmış sayfalar boş görünmez', async ({ page }, bilgi) => {
  const icerik = await hazirla()
  const site = await sunucuAc()
  await page.clock.setFixedTime('2026-12-28T06:00:00Z')
  await sahteSunucu(page.context(), { icerik })
  await page.goto(site.adres)
  await gir(page)
  await expect(page.locator('.bant')).toBeVisible()
  // Her dersten bir gün, eski ve yeni sorular ile notlar
  const ornekler = ['2026-12-28/dosya/4?s=2', '2026-12-28/dosya/5?s=7', '2027-01-14/dosya/2?s=2', '2027-01-27/dosya/5?s=3', '2027-02-10/dosya/4?s=3', '2027-03-03/dosya/2?s=3', '2027-03-22/dosya/4?s=5']
  for (const o of ornekler) {
    await page.evaluate(() => void (location.hash = '#/plan'))
    await expect(page.locator('.takvim').first()).toBeVisible()
    await page.evaluate((y) => void (location.hash = `#/gun/${y}`), o)
    const no = o.split('s=')[1]
    const tuval = page.locator(`#s${no} [data-hazir] canvas`)
    await expect(tuval, o).toBeVisible({ timeout: 15_000 })
    const koyu = await tuval.evaluate((c: HTMLCanvasElement) => {
      const v = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 0; i < v.length; i += 40) if (v[i]! + v[i + 1]! + v[i + 2]! < 380) n++
      return n / (v.length / 40)
    })
    console.log(bilgi.project.name, o, `koyu %${(koyu * 100).toFixed(1)}`)
    expect(koyu, o).toBeGreaterThan(0.004)
    await page.screenshot({ path: `test-results/sayfa-${bilgi.project.name}-${o.replace(/\W/g, '_')}.png` })
  }
  await site.kapat()
})
