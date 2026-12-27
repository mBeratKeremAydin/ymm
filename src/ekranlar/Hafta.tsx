import type { Gun } from '../veri/icerik'
import { konuZorluklari, topla, type Hafta, type SoruSonucu, type Zorluk } from '../veri/hafta'
import { useKayitlar } from '../veri/kayit'
import { raporlar } from '../veri/rapor'
import { gunAy, kisaTarih } from '../veri/takvim'
import { gunYolu } from '../yol'
import { useOrtam } from './ortak'
import { ANLASILDI, Bolum, SONUC } from './Rapor'

function useGunAdi() {
  const { icerik } = useOrtam()
  return (id: string) => gunAy(icerik.gunler.find((g) => g.id === id)?.tarih ?? id)
}

function Zor({ liste }: { liste: Zorluk[] }) {
  const ad = useGunAdi()
  return liste.map((x, i) => <li key={i}>{x.kod}: {x.nokta} <em>{ANLASILDI[x.anlasildi]}, <a href={gunYolu(x.gun)}>{ad(x.gun)}</a></em></li>)
}
function Soru({ liste }: { liste: SoruSonucu[] }) {
  const ad = useGunAdi()
  return liste.map((x, i) => <li key={i}>{x.kod}: {x.soru} <em>{SONUC[x.sonuc]}, <a href={gunYolu(x.gun)}>{ad(x.gun)}</a></em></li>)
}

/** Haftanın raporlarından çıkanlar, önce anlaşılmayanlar. */
export function HaftaOzeti({ hafta: h }: { hafta: Hafta }) {
  const ad = useGunAdi()
  if (!h.gunler.length) return null
  const bos = !h.zor.length && !h.soru.length && !h.tekrar.length
  return (
    <section className="rapor" aria-label="Haftanın özeti">
      <h2>Haftanın raporlarından</h2>
      <p>{h.gunler.length} ders gününün {h.gunler.filter((g) => g.raporlar.length).length} tanesinde rapor var.</p>
      {h.raporsuz.length > 0 && (
        <p className="uyari">
          Raporu eksik: {h.raporsuz.map((g, i) => <span key={g.id}>{i > 0 && ', '}<a href={gunYolu(g.id)}>{kisaTarih(g.tarih)}</a></span>)}. Bu günlerin zorlanılan yerleri aşağıda görünmez.
        </p>
      )}
      {h.zor.length > 0 && <Bolum ad="Zorlanılan yerler"><Zor liste={h.zor} /></Bolum>}
      {h.soru.length > 0 && <Bolum ad="Yanlış ya da eksik kalan sorular"><Soru liste={h.soru} /></Bolum>}
      {h.tekrar.length > 0 && <Bolum ad="Tekrar edilecekler">{h.tekrar.map((x, i) => <li key={i}>{x.kod}: {x.madde} <em><a href={gunYolu(x.gun)}>{ad(x.gun)}</a></em></li>)}</Bolum>}
      {h.eksikKonu.length > 0 && <Bolum ad="Tamamlanmayan konular">{h.eksikKonu.map(({ konu, gun }) => <li key={gun.id + konu.kod}>{konu.kod} {konu.baslik} <em><a href={gunYolu(gun.id)}>{gunAy(gun.tarih)}</a></em></li>)}</Bolum>}
      {bos && h.raporlar.length > 0 && <p>Raporlarda zorlanılan yer ya da tekrar maddesi yok.</p>}
    </section>
  )
}

/** Kampta günün konularında daha önce zorlanılan yerler. */
export function KampZorluklari({ gun }: { gun: Gun }) {
  const z = konuZorluklari(useKayitlar(), gun.konular.map((x) => x.kod))
  if (!z.zor.length && !z.soru.length) return null
  return (
    <section className="rapor" aria-label="Daha önce zorlanılanlar">
      <h2>Bu konularda daha önce zorlanılanlar</h2>
      {z.zor.length > 0 && <Bolum ad="Zorlanılan yerler"><Zor liste={z.zor} /></Bolum>}
      {z.soru.length > 0 && <Bolum ad="Yanlış ya da eksik kalan sorular"><Soru liste={z.soru} /></Bolum>}
    </section>
  )
}

/** Bütün program boyunca zorlanılanlar, konu konu; en çok zorlanılan konu başta. */
export function Zorlanilanlar() {
  const { icerik } = useOrtam()
  const t = topla(raporlar(useKayitlar()))
  const konular = [...new Set([...t.zor, ...t.soru].map((x) => x.kod))]
    .map((kod) => {
      const zor = t.zor.filter((x) => x.kod === kod)
      const soru = t.soru.filter((x) => x.kod === kod)
      return { kod, zor, soru, acik: zor.filter((x) => x.anlasildi !== 'evet').length + soru.length }
    })
    .sort((a, b) => b.acik - a.acik || b.zor.length - a.zor.length)
  if (!konular.length) return null
  return (
    <section aria-labelledby="zorlanilan">
      <h2 id="zorlanilan">Zorlanılan konular <span className="soluk">({konular.length})</span></h2>
      {konular.map((x) => (
        <details key={x.kod} className="soru-grubu">
          <summary>
            <span className="kod">{x.kod}</span>
            <span><strong>{icerik.konular[x.kod]?.baslik ?? x.kod}</strong><small>{x.zor.length} zorlanılan yer, {x.soru.length} yanlış ya da eksik soru</small></span>
          </summary>
          <ul><Zor liste={x.zor} /><Soru liste={x.soru} /></ul>
        </details>
      ))}
    </section>
  )
}
