// İçeriği sunucuya yükler. Değişmeyen dosyaya dokunmaz, yarıda kalırsa kaldığı yerden sürer.
//   node araclar/yukle.mjs            yükler
//   node araclar/yukle.mjs --kontrol  yalnız kaynakla sunucuyu karşılaştırır
import { readFileSync } from 'node:fs'
import { yoneticiBaglan } from './anahtar.mjs'
import { icerikHazirla } from './icerik.mjs'

const vt = yoneticiBaglan()
const yerel = icerikHazirla()
const kontrol = process.argv.includes('--kontrol')
const bak = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}
const TABLO = [
  ['icerik_gun', 'tarih', yerel.gunler],
  ['icerik_konu', 'kod', yerel.konular],
  ['icerik_soru', 'id', yerel.sorular],
  ['icerik_genel', 'ad', yerel.genel],
]

async function hepsi(tablo, anahtar, sutun = '*', adim = 1000) {
  const s = []
  for (;;) {
    const p = bak(await vt.from(tablo).select(sutun).order(anahtar).range(s.length, s.length + adim - 1))
    s.push(...p)
    if (p.length < adim) return s
  }
}
// Sunucu jsonb alanlarının sırasını değiştirir; karşılaştırma sıradan bağımsız yapılır.
const duz = (o) =>
  Array.isArray(o) ? o.map(duz) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, duz(o[k])])) : o
const ayni = (a, b) => JSON.stringify(duz(a)) === JSON.stringify(duz(b))

async function depo() {
  const klasorler = [...new Set(yerel.dosyalar.map((d) => d.satir.yol.split('/')[0]))]
  const bulunan = new Map()
  await sirayla(klasorler, 10, async (k) => {
    for (const f of bak(await vt.storage.from('paketler').list(k, { limit: 100 }))) bulunan.set(`${k}/${f.name}`, f.metadata.size)
  })
  return bulunan
}

async function sirayla(liste, genislik, is) {
  const kuyruk = [...liste]
  await Promise.all(Array.from({ length: genislik }, async () => { while (kuyruk.length) await is(kuyruk.shift()) }))
}

if (!kontrol) {
  for (const [tablo, anahtar, satirlar] of TABLO) {
    const s = satirlar.filter((x) => x.ad !== 'surum')
    for (let i = 0; i < s.length; i += 100) bak(await vt.from(tablo).upsert(s.slice(i, i + 100), { onConflict: anahtar }))
    console.log(tablo, s.length)
  }
  const eski = new Map((await hepsi('icerik_dosya', 'yol', 'yol, ozet')).map((d) => [d.yol, d.ozet]))
  const yeni = yerel.dosyalar.filter((d) => eski.get(d.satir.yol) !== d.satir.ozet)
  console.log(`yüklenecek dosya: ${yeni.length}/${yerel.dosyalar.length}`)
  let bitti = 0
  await sirayla(yeni, 6, async ({ yerel: yol, satir }) => {
    for (let deneme = 1; ; deneme++) {
      try {
        bak(await vt.storage.from('paketler').upload(satir.yol, readFileSync(yol), { contentType: 'application/pdf', upsert: true, cacheControl: '31536000' }))
        break
      } catch (e) {
        if (deneme === 4) throw e
        await new Promise((r) => setTimeout(r, 2000 * deneme))
      }
    }
    bak(await vt.from('icerik_dosya').upsert(satir))
    if (++bitti % 25 === 0) console.log(`${bitti}/${yeni.length}`)
  })
  // Kaynakta artık olmayanlar kaldırılır.
  const yollar = new Set(yerel.dosyalar.map((d) => d.satir.yol))
  const fazla = [...eski.keys()].filter((y) => !yollar.has(y))
  if (fazla.length) {
    bak(await vt.storage.from('paketler').remove(fazla))
    bak(await vt.from('icerik_dosya').delete().in('yol', fazla))
  }
  for (const [tablo, anahtar, satirlar] of TABLO) {
    const var_ = new Set(satirlar.map((s) => s[anahtar]))
    const f = (await hepsi(tablo, anahtar, anahtar)).map((s) => s[anahtar]).filter((a) => !var_.has(a))
    for (let i = 0; i < f.length; i += 50) bak(await vt.from(tablo).delete().in(anahtar, f.slice(i, i + 50)))
  }
  bak(await vt.from('icerik_genel').upsert(yerel.genel.find((g) => g.ad === 'surum')))
}

let hata = 0
for (const [tablo, anahtar, satirlar] of [...TABLO, ['icerik_dosya', 'yol', yerel.dosyalar.map((d) => d.satir)]]) {
  const uzak = new Map((await hepsi(tablo, anahtar, '*', tablo === 'icerik_soru' ? 200 : 1000)).map((s) => [s[anahtar], s]))
  const farkli = satirlar.filter((s) => { const u = uzak.get(s[anahtar]); return !u || !Object.keys(s).every((k) => ayni(s[k], u[k])) })
  const sorun = farkli.length + Math.abs(uzak.size - satirlar.length)
  hata += sorun
  console.log(`${sorun ? 'FARKLI' : 'aynı  '} ${tablo}: kaynak ${satirlar.length}, sunucu ${uzak.size}, farklı ${farkli.length}`)
}
const d = await depo()
const eksik = yerel.dosyalar.filter((x) => d.get(x.satir.yol) !== x.satir.boyut)
hata += eksik.length + Math.abs(d.size - yerel.dosyalar.length)
console.log(`${eksik.length ? 'FARKLI' : 'aynı  '} dosya alanı: ${d.size} dosya, ${([...d.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB, boyutu tutmayan ${eksik.length}`)
process.exit(hata ? 1 : 0)
