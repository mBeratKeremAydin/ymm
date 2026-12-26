// Herkese açık depoya ve siteye ders içeriği, kişi adı ya da gizli anahtar girmesini engeller.
//   node araclar/denetle.mjs            depodaki dosyalar (ve varsa dist)
// İçerik ve ad karşılaştırması yalnız kaynak klasörün bulunduğu bilgisayarda yapılır.
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { kelimeler, dosyaSorunu, metinSorunlari, yasakBul, parcaKumesi, parcaBul } from './denetim-kurallari.mjs'

const kok = resolve(import.meta.dirname, '..')
const zorunluYerel = !process.env.CI
const depo = execSync('git ls-files -co --exclude-standard -z', { cwd: kok }).toString().split('\0').filter(Boolean)
const dist = existsSync(join(kok, 'dist'))
  ? readdirSync(join(kok, 'dist'), { recursive: true }).map((d) => join('dist', String(d))).filter((d) => statSync(join(kok, d)).isFile())
  : []

let yasak = []
let parcalar = null
const liste = join(kok, 'yerel/yasak-kelimeler.txt')
const veri = resolve(kok, '../04 - GÜNLÜK DERS PAKETLERİ/veri')
if (existsSync(liste) && existsSync(veri)) {
  yasak = readFileSync(liste, 'utf8').split(/\r?\n/).filter((s) => s.trim())
  const metinler = []
  const gez = (o) => {
    if (typeof o === 'string') metinler.push(o)
    else if (o && typeof o === 'object') Object.values(o).forEach(gez)
  }
  readdirSync(veri).filter((d) => d.endsWith('.json')).forEach((d) => gez(JSON.parse(readFileSync(join(veri, d), 'utf8'))))
  parcalar = parcaKumesi(metinler)
} else if (zorunluYerel) {
  console.error('Yerel karşılaştırma yapılamadı: yasak kelime listesi ya da veri klasörü bulunamadı.')
  process.exit(1)
}

const sorunlar = []
let sayi = 0
for (const yol of [...depo, ...dist]) {
  const tam = join(kok, yol)
  if (!existsSync(tam)) continue
  sayi++
  const ad = relative(kok, tam).replaceAll('\\', '/')
  const ekle = (s) => sorunlar.push(`${ad}: ${s}`)
  const d = dosyaSorunu(ad, statSync(tam).size)
  if (d) ekle(d)
  if (extname(ad) === '.png') continue
  const metin = readFileSync(tam, 'utf8')
  metinSorunlari(metin).forEach(ekle)
  if (ad === 'package-lock.json') continue
  const k = kelimeler(metin)
  if (yasakBul(k, yasak)) ekle('yerel listedeki bir ad geçiyor')
  if (parcalar) {
    const p = parcaBul(k, parcalar)
    if (p) ekle(`ders içeriğinden metin geçiyor (“${p}”)`)
  }
}

if (sorunlar.length) {
  console.error(`DENETİM GEÇMEDİ, ${sorunlar.length} sorun:\n- ${sorunlar.join('\n- ')}`)
  process.exit(1)
}
console.log(`Denetim temiz: ${sayi} dosya${parcalar ? `, ${parcalar.size} içerik parçasıyla karşılaştırıldı` : ' (içerik karşılaştırması yalnız yerelde yapılır)'}`)
