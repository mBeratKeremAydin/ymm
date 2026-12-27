// Arama verisini hazırlar ve yükler: soru metinleri, ders notu, kanun ve ek okuma sayfaları. Yalnız değişen satır gider.
//   node araclar/arama.mjs            yükler
//   node araclar/arama.mjs --kontrol  yalnız karşılaştırır
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { satirla } from '../src/veri/pdf.ts'
import { sade } from '../src/veri/sade.ts'
import { yoneticiBaglan } from './anahtar.mjs'
import { icerikHazirla, notrle } from './icerik.mjs'

const ONBELLEK = resolve(import.meta.dirname, '../yerel/sayfa-metni.json')
const SAYFALI = /^(Ders Notları|Kanun|Ek Okuma)/

async function sayfaMetinleri(dosyalar) {
  const eski = existsSync(ONBELLEK) ? JSON.parse(readFileSync(ONBELLEK, 'utf8')) : {}
  const eksik = dosyalar.filter((d) => !eski[d.satir.ozet])
  if (eksik.length) {
    // Okuma işlemciyi yorar, dört iş parçacığına bölünür.
    const parcalar = Array.from({ length: 4 }, (_, i) => eksik.filter((_, n) => n % 4 === i).map((d) => ({ yol: d.yerel, ozet: d.satir.ozet })))
    const cikan = await Promise.all(parcalar.map((p) => new Promise((tamam, hata) => new Worker(new URL(import.meta.url), { workerData: p }).once('message', tamam).once('error', hata))))
    Object.assign(eski, ...cikan)
    writeFileSync(ONBELLEK, JSON.stringify(Object.fromEntries(dosyalar.map((d) => [d.satir.ozet, eski[d.satir.ozet]]))))
  }
  return (d) => eski[d.satir.ozet]
}

const temiz = (s) => notrle(s).normalize('NFKC').replace(/[\ud800-\udfff]+/g, ' ').replace(/-\n(?=[a-zçğıöşü])/g, '').replace(/[ \t\u0000-\u0008]+/g, ' ').replace(/\n{2,}/g, '\n').trim()
function satir(id, tur, ders, konular, yil, baslik, ham, hedef) {
  const metin = temiz(ham)
  const s = { id, tur, ders, konular, yil, baslik, metin, sade: sade(metin), hedef }
  return { ...s, ozet: createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16) }
}

export async function aramaHazirla() {
  const { gunler, sorular, dosyalar } = icerikHazirla()
  const cikan = sorular.map(({ id, ders, yil, konular, veri: v }) =>
    v.tur === 'kurs'
      ? satir(`K-${v.konu}-${v.no}`, 'soru', ders, konular, null, `Kurs sorusu ${v.no}`, `${v.soru}\n${v.cevap ?? ''}`, null)
      : satir(id, 'soru', ders, konular, yil, `${v.sinav}, ${v.soru}`, `${v.soru_metni ?? ''}\n${v.cevap_metni ?? ''}`, null),
  )
  const dersGunu = new Map(gunler.filter((g) => g.tur === 'konu').map((g) => [g.tarih, g]))
  const hedefler = dosyalar.filter((d) => dersGunu.has(d.satir.tarih) && SAYFALI.test(d.satir.ad))
  const metinler = await sayfaMetinleri(hedefler)
  const gorulen = new Set()
  for (const d of hedefler) {
    const { tarih, no, ad } = d.satir
    const baglar = dersGunu.get(tarih).veri.kaynaklar.filter((k) => k.dosya === no).sort((a, b) => a.sayfa - b.sayfa)
    metinler(d).forEach((ham, i) => {
      const sayfa = i + 1
      const bag = baglar.filter((k) => k.sayfa <= sayfa).at(-1)
      const metin = temiz(ham)
      // Aynı sayfa iki güne konduysa bir kez çıkar.
      const iz = `${bag?.konu}:${metin}`
      if (metin.length < 40 || gorulen.has(iz)) return
      gorulen.add(iz)
      const konu = bag ? [bag.konu] : []
      cikan.push(satir(`${tarih}/${no}/${sayfa}`, 'sayfa', konu[0]?.[0] ?? dersGunu.get(tarih).ders[0], konu, null, bag ? `${ad}: ${bag.ad}` : ad, metin, { gun: tarih, no, sayfa }))
    })
  }
  return cikan
}

if (!isMainThread && Array.isArray(workerData)) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const cikan = {}
  for (const { yol, ozet } of workerData) {
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(yol)), verbosity: 0 }).promise
    const s = []
    for (let n = 1; n <= pdf.numPages; n++) s.push(satirla((await (await pdf.getPage(n)).getTextContent()).items).join('\n'))
    cikan[ozet] = s
    await pdf.loadingTask.destroy()
  }
  parentPort.postMessage(cikan)
} else if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const yerel = await aramaHazirla()
  const vt = yoneticiBaglan()
  const bak = ({ data, error }) => {
    if (error) throw new Error(error.message)
    return data
  }
  const uzakOku = async () => {
    const s = []
    for (;;) {
      const p = bak(await vt.from('arama').select('id, ozet').order('id').range(s.length, s.length + 999))
      s.push(...p)
      if (p.length < 1000) return new Map(s.map((x) => [x.id, x.ozet]))
    }
  }
  if (!process.argv.includes('--kontrol')) {
    const uzak = await uzakOku()
    const yeni = yerel.filter((s) => uzak.get(s.id) !== s.ozet)
    const parca = Array.from({ length: Math.ceil(yeni.length / 60) }, (_, i) => yeni.slice(i * 60, i * 60 + 60))
    await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = parca.shift()); ) bak(await vt.from('arama').upsert(p)) }))
    const var_ = new Set(yerel.map((s) => s.id))
    const fazla = [...uzak.keys()].filter((i) => !var_.has(i))
    for (let i = 0; i < fazla.length; i += 50) bak(await vt.from('arama').delete().in('id', fazla.slice(i, i + 50)))
    console.log(`yüklenen ${yeni.length}, kaldırılan ${fazla.length}`)
  }
  const uzak = await uzakOku()
  const farkli = yerel.filter((s) => uzak.get(s.id) !== s.ozet).length + Math.abs(uzak.size - yerel.length)
  console.log(`${farkli ? 'FARKLI' : 'aynı'}: kaynak ${yerel.length}, sunucu ${uzak.size}, farklı ${farkli}`)
  process.exit(farkli ? 1 : 0)
}
