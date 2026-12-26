import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import * as webpush from 'web-push'

export const DERLEME = 'testler/.derleme'

/** Güncelleme denemesi için aynı uygulamanın iki sürümünü derler. */
export default function hazirla() {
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
