import { readFileSync } from 'node:fs'
import { chromium, expect, test } from '@playwright/test'
import * as webpush from 'web-push'
import { DERLEME } from './hazirla'
import { sunucuAc } from './sunucu'

// Gerçek yol: bilgisayardaki Chrome, tarayıcının kendi bildirim servisi ve imzalı gönderim.
test('gerçek bildirim ulaşır', async ({}, bilgi) => {
  test.skip(bilgi.project.name !== 'masaustu' || Boolean(process.env.CI), 'yalnız masaüstü Chrome’da')
  const site = await sunucuAc()
  const profil = await chromium.launchPersistentContext(bilgi.outputPath('profil'), { channel: 'chrome', headless: false })
  try {
    await profil.grantPermissions(['notifications'], { origin: new URL(site.adres).origin })
    const sayfa = await profil.newPage()
    await sayfa.goto(site.adres)
    await sayfa.getByRole('button', { name: 'Bildirimleri aç' }).click()
    await expect(sayfa.locator('[data-durum=acik]')).toBeVisible({ timeout: 15_000 })
    const abone = await sayfa.evaluate(async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription())!.toJSON())

    const a = JSON.parse(readFileSync(`${DERLEME}/vapid.json`, 'utf8'))
    webpush.setVapidDetails('https://example.com', a.publicKey, a.privateKey)
    const y = await webpush.sendNotification(abone as webpush.PushSubscription, JSON.stringify({ baslik: 'Ders vakti geliyor', metin: 'Deneme', adres: '#/bugun', etiket: 'ders' }))
    expect(y.statusCode).toBe(201)
    await expect
      .poll(() => sayfa.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((b) => b.title)), { timeout: 15_000 })
      .toEqual(['Ders vakti geliyor'])
  } finally {
    await profil.close()
    await site.kapat()
  }
})
