import { createHash } from 'node:crypto'
import { basename, extname } from 'node:path'

const UZANTI = new Set(['.ts', '.tsx', '.mjs', '.js', '.css', '.html', '.md', '.yml', '.sql', '.toml', '.webmanifest'])
const TAM_AD = new Set(['.gitignore', '.gitattributes', 'pre-push', 'pre-commit', 'robots.txt', 'package.json', 'package-lock.json', 'tsconfig.json', 'config.jsonc'])
const RESIM = /^(public|dist)\/ikon-[a-z0-9-]+\.png$/
const SINIR = 400_000

export function dosyaSorunu(ad, boyut) {
  const b = basename(ad)
  if (/^dist\/pdf-coz\/[a-z0-9_]+\.wasm$/.test(ad)) return null
  if (RESIM.test(ad)) return boyut > 60_000 ? 'simge beklenenden büyük' : null
  if (!TAM_AD.has(b) && !UZANTI.has(extname(ad))) return 'izin verilmeyen dosya türü'
  if (b === 'package-lock.json') return null
  // Kitaplıklar derlenmiş sitede büyük olabilir.
  if (boyut > (ad.startsWith('dist/') ? 3_000_000 : SINIR)) return 'dosya beklenenden büyük'
  return null
}

const GIZLI = [
  [/sb_secret_[A-Za-z0-9_-]{8,}/, 'Supabase gizli anahtarı'],
  [/sbp_[a-f0-9]{20,}/, 'Supabase erişim anahtarı'],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub anahtarı'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'özel anahtar'],
  [/postgres(ql)?:\/\/[^\s:]+:[^\s@[]+@/, 'veritabanı şifresi'],
  [/VAPID[A-Z_]*(GIZLI|PRIVATE)[A-Z_]*\s*[=:]\s*['"]?[A-Za-z0-9_-]{40,}/, 'bildirim gizli anahtarı'],
]

export function metinSorunlari(metin) {
  const s = GIZLI.filter(([d]) => d.test(metin)).map(([, ad]) => `gizli bilgi: ${ad}`)
  for (const m of metin.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    if (/service_role/.test(Buffer.from(m[1], 'base64url').toString())) s.push('gizli bilgi: service_role anahtarı')
  }
  if (/[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud|yandex)\.[a-z]{2,}/i.test(metin)) s.push('e-posta adresi')
  return s
}

export const kelimeler = (m) => m.toLocaleLowerCase('tr').match(/[\p{L}\p{N}]+/gu) ?? []

export function yasakBul(k, yasak) {
  const metin = ` ${k.join(' ')} `
  return yasak.some((y) => metin.includes(` ${kelimeler(y).join(' ')} `))
}

const BOY = 7
const ozet = (p) => createHash('md5').update(p).digest('base64').slice(0, 12)

export function parcaKumesi(metinler) {
  const s = new Set()
  for (const m of metinler) {
    const k = kelimeler(m)
    for (let i = 0; i + BOY <= k.length; i++) s.add(ozet(k.slice(i, i + BOY).join(' ')))
  }
  return s
}

export function parcaBul(k, kume) {
  for (let i = 0; i + BOY <= k.length; i++) {
    const parca = k.slice(i, i + BOY)
    // Sayı dizileri ve tek harfli kod parçaları ders metni sayılmaz.
    if (parca.filter((x) => /\p{L}{3}/u.test(x)).length < 4) continue
    const p = parca.join(' ')
    if (kume.has(ozet(p))) return p
  }
  return null
}
