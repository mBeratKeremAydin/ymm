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
    await sayfa.getByRole('button', { name: 'Bildirimleri aç' }).click()
    await expect(sayfa.locator('[data-durum=acik]')).toBeVisible({ timeout: 70_000 })
    await sayfa.getByRole('button', { name: 'Deneme bildirimi gönder' }).click()
    await expect(sayfa.getByRole('status')).toContainText('15 saniye')
    expect(kayit.deneme).toBe(1)
    const abone = kayit.abone!
    expect(abone.cihaz).toBe('windows')

    const a = JSON.parse(readFileSync(`${DERLEME}/vapid.json`, 'utf8'))
    webpush.setVapidDetails('https://example.com', a.publicKey, a.privateKey)
    const y = await webpush.sendNotification({ endpoint: abone.uc, keys: { p256dh: abone.p256dh, auth: abone.gizli } }, JSON.stringify({ baslik: 'Ders vakti geliyor', metin: 'Deneme', adres: '#/bugun', etiket: 'ders' })).catch((e) => { throw new Error(`gönderim ${e.statusCode}: ${e.body}`) })
    expect(y.statusCode).toBe(201)
    await expect
      .poll(() => sayfa.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((b) => b.title)), { timeout: 15_000 })
      .toEqual(['Ders vakti geliyor'])
  } finally {
    await profil.close()
    await site.kapat()
  }
})
