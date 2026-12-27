import { readFileSync } from 'node:fs'
import { chromium, expect, test } from '@playwright/test'
import * as webpush from 'web-push'
import { gir, sahteSunucu } from './sahte'
import { DERLEME } from './hazirla'
import { sunucuAc } from './sunucu'

test.describe.configure({ timeout: 100_000 })

// Yeni bir Chrome profilinin bildirim servisine ilk kaydı 40 saniyeyi bulabiliyor, bu yüzden profil saklanır.
const PROFIL = 'testler/.derleme/profil'

// Gerçek yol: bilgisayardaki Chrome, tarayıcının kendi bildirim servisi ve imzalı gönderim.
test('gerçek bildirim ulaşır', async ({}, bilgi) => {
  test.skip(bilgi.project.name !== 'masaustu' || Boolean(process.env.CI), 'yalnız masaüstü Chrome’da')
  const site = await sunucuAc()
  const profil = await chromium.launchPersistentContext(PROFIL, { channel: 'chrome', headless: false })
  try {
    await profil.grantPermissions(['notifications'], { origin: new URL(site.adres).origin })
    const sayfa = await profil.newPage()
    const kayit = await sahteSunucu(sayfa)
    await sayfa.goto(site.adres)
    await gir(sayfa)
    await sayfa.getByRole('link', { name: 'Ayarlar' }).click()
    await sayfa.getByRole('button', { name: 'Bildirimleri aç' }).click()
    await expect(sayfa.locator('[data-durum=acik]')).toBeVisible({ timeout: 70_000 })
    await sayfa.getByRole('button', { name: 'Deneme bildirimi gönder' }).click()
    await expect(sayfa.getByRole('status')).toContainText('15 saniye')
    expect(kayit.deneme).toBe(1)
    const abone = kayit.abone!
    expect(abone.cihaz).toBe('windows')

    const a = JSON.parse(readFileSync(`${DERLEME}/vapid.json`, 'utf8'))
    webpush.setVapidDetails('https://example.com', a.publicKey, a.privateKey)
    // Bildirim servisi yeni aboneliği ilk saniyelerde tanımayabiliyor: 410 veriyor ya da alıp iletmiyor.
    let deneme = 0
    await expect(async () => {
      deneme++
      const y = await webpush.sendNotification({ endpoint: abone.uc!, keys: { p256dh: abone.p256dh!, auth: abone.gizli! } }, JSON.stringify({ baslik: 'Ders vakti geliyor', metin: 'Deneme', adres: '#/', etiket: 'ders' }))
      expect(y.statusCode).toBe(201)
      await expect.poll(() => sayfa.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((b) => b.title)), { timeout: 8000 }).toEqual(['Ders vakti geliyor'])
    }).toPass({ timeout: 45_000, intervals: [3000] })
    console.log(`bildirim ${deneme}. gönderimde ulaştı`)

    // Kayıt sunucuda duruyorsa abonelik aynı kalır, sunucu sildiyse yenisi alınır.
    const kaydedildi = () => sayfa.waitForResponse((r) => r.url().endsWith('/abone_kaydet') && r.request().method() === 'POST')
    await Promise.all([kaydedildi(), sayfa.reload()])
    expect(kayit.abone!.uc).toBe(abone.uc)
    kayit.abone = null
    await Promise.all([kaydedildi(), sayfa.reload()])
    expect(kayit.abone!.uc).not.toBe(abone.uc)
  } finally {
    await profil.close()
    await site.kapat()
  }
})
