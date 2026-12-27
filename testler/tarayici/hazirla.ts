import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import * as webpush from 'web-push'

export const DERLEME = 'testler/.derleme'

const satirlar = (tarih: string) => `#RAPOR | ${tarih} | A
#KONU | A1 | çalışıldı
#KONU | A2 | kısmen
#ZOR | A1 | hayır | Uydurma istisnanın hangi yıldan başladığı ve bu yılın sınırının nasıl hesaplandığı sürekli karıştırıldı
#SORU | 2026/1 soru 2 | A1 | doğru
#SORU | 2025/2 soru 1 | A2 | yanlış
#TEKRAR | A1 | Uydurma istisnanın sınırı`

/** Gerçek PDF dosyaları: düzgün, satırları bozuk, taranmış. */
async function raporlariUret() {
  mkdirSync(`${DERLEME}/rapor`, { recursive: true })
  const t = await chromium.launch()
  const s = await t.newPage()
  const yap = async (ad: string, govde: string) => {
    await s.setContent(`<meta charset="utf-8"><body style="font:16px Arial"><h1>Gün Sonu Raporu</h1>${govde}`)
    await s.pdf({ path: `${DERLEME}/rapor/${ad}.pdf`, format: 'A4' })
  }
  const uzun = '<p>Uydurma özet metni. </p>'.repeat(60)
  const p = (m: string) => m.split('\n').map((x) => `<p>${x}</p>`).join('')
  await yap('duzgun', uzun + p(satirlar('2026-12-28')))
  await yap('ertesi', uzun + p(satirlar('2026-12-29')))
  await yap('satirsiz', uzun)
  await yap('yarim', uzun + p('#RAPOR | 2026-12-28 | A\n#KONU | A1 | çalışıldı\n#ZOR | A1\n#SORU | 2026/1 | A1 | bilmem'))
  await s.setContent(`<meta charset="utf-8"><body style="font:20px Arial">${p(satirlar('2026-12-28'))}`)
  const resim = (await s.screenshot()).toString('base64')
  await s.setContent(`<img src="data:image/png;base64,${resim}" style="width:100%">`)
  await s.pdf({ path: `${DERLEME}/rapor/taranmis.pdf`, format: 'A4' })
  await t.close()
  writeFileSync(`${DERLEME}/rapor/bozuk.pdf`, 'bu bir pdf değil')
}

/** Güncelleme denemesi için aynı uygulamanın iki sürümünü derler. */
export default async function hazirla() {
  await raporlariUret()
  const anahtar = webpush.generateVAPIDKeys()
  mkdirSync(DERLEME, { recursive: true })
  writeFileSync(`${DERLEME}/vapid.json`, JSON.stringify(anahtar))
  for (const surum of ['deneme-1', 'deneme-2'])
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', `${DERLEME}/${surum}`, '--logLevel', 'error'], {
      env: {
        ...process.env,
        SURUM: surum,
        VITE_SUPABASE_URL: 'https://ornek.test',
        VITE_SUPABASE_ANAHTAR: 'deneme',
        VITE_VAPID_ACIK: anahtar.publicKey,
      },
      stdio: 'inherit',
    })
}
