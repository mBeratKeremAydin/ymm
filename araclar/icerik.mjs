// Kaynak klasörü okuyup sunucuya gidecek satırlara çevirir. Kurs ve kişi adları burada nötrleşir.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const KAYNAK = resolve(import.meta.dirname, '../../04 - GÜNLÜK DERS PAKETLERİ')
const oku = (d) => JSON.parse(readFileSync(join(KAYNAK, 'veri', d), 'utf8'))

// Hangi adın neye çevrileceği yalnız bu bilgisayardaki dosyada yazar.
const kural = JSON.parse(readFileSync(resolve(import.meta.dirname, '../yerel/notrle.json'), 'utf8'))
const metinKurali = kural.metin.map(([ara, yaz]) => [new RegExp(ara, 'g'), yaz])
export const notrle = (s) => metinKurali.reduce((m, [ara, yaz]) => m.replace(ara, yaz), s)
const alanlar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [kural.alanlar[k] ?? k, v]))

export const depoYolu = (gun, no) => `${gun}/${no}.pdf`
const ozetle = (b) => createHash('sha256').update(b).digest('hex')

export function icerikHazirla() {
  const program = oku('gunler.json')
  const konu = oku('konular.json')
  const kaynaklar = oku('kaynaklar.json')
  const dosyalar = []
  const ekle = (yerel, yol, tarih, no, ad, sayfa) => {
    const tam = join(KAYNAK, yerel)
    dosyalar.push({ yerel: tam, satir: { yol, tarih, no, ad: notrle(ad), sayfa, boyut: statSync(tam).size, ozet: ozetle(readFileSync(tam)) } })
  }

  const gunler = program.gunler.map(({ klasor: _, dosyalar: d = [], ...g }) => {
    d.forEach((f) => ekle(f.yol, depoYolu(g.tarih, f.no), g.tarih, f.no, f.ad, f.sayfa))
    return {
      tarih: g.tarih,
      tur: g.tur,
      ders: g.ders ?? [],
      veri: { ...alanlar(g), dosyalar: d.map((f) => ({ no: f.no, ad: notrle(f.ad), sayfa: f.sayfa, boyut: statSync(join(KAYNAK, f.yol)).size })) },
    }
  })
  readdirSync(join(KAYNAK, '00 Ortak Dosyalar')).sort().forEach((ad, i) => {
    const sayfa = (readFileSync(join(KAYNAK, '00 Ortak Dosyalar', ad), 'latin1').match(/\/Type\s*\/Page\b/g) ?? []).length
    ekle(`00 Ortak Dosyalar/${ad}`, depoYolu('ortak', i + 1), null, i + 1, ad.replace(/\.pdf$/, ''), sayfa)
  })

  const konular = Object.values(konu).map((k, i) => ({ kod: k.kod, ders: k.ders, sira: i, veri: k }))
  const sorular = ['gelir', 'vergi', 'harcama', 'revizyon', 'finansal'].flatMap((d) =>
    oku(`sorular-${d}.json`).map(({ kaynak: _, soru_sayfalari: __, cevap_sayfalari: ___, ...s }) => ({
      id: s.id, ders: s.id[0], yil: Number(s.yil), konular: s.konular, veri: s,
    })),
  )
  oku(kural.kurs_dosyasi).forEach((s) =>
    sorular.push({ id: `K-${s.konu}-${s.tarih}-${s.no}`, ders: s.konu[0], yil: null, konular: [s.konu], veri: { ...s, tur: 'kurs' } }),
  )

  const notlar = Object.fromEntries(
    Object.entries(kaynaklar.notlar).map(([k, { dosya: _, ...n }]) => [k, { ad: notrle(n.ad), aciklama: notrle(n.aciklama ?? '') }]),
  )
  const { dersler, sinav, baslangic, bitis } = program
  const genel = [
    { ad: 'program', veri: { dersler, sinav, baslangic, bitis } },
    { ad: 'kaynaklar', veri: { notlar } },
  ]
  // Uygulama bu özet değişmedikçe içeriği yeniden indirmez.
  genel.push({ ad: 'surum', veri: { ozet: ozetle(JSON.stringify([gunler, konular, genel, dosyalar.map((d) => d.satir)])).slice(0, 16) } })
  return { gunler, konular, sorular, genel, dosyalar }
}
