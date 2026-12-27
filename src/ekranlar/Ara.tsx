import { useEffect, useMemo, useState } from 'react'
import { kayitAra, konuAra, SINIR, sunucuAra, type SunucuSonucu } from '../veri/ara'
import { useKayitlar } from '../veri/kayit'
import { sade } from '../veri/sade'
import { SORU_DURUMU, soruDurumu, soruYerleri, type SoruDurumu } from '../veri/soru'
import { gunAy, kisaTarih, soruAdi } from '../veri/takvim'
import { dosyaYolu, gunYolu, konuYolu } from '../yol'
import { useOrtam } from './ortak'
import { SoruIsareti } from './SoruIsareti'

type Tur = '' | 'konu' | 'soru' | 'sayfa' | 'kayit'
const TUR: [Tur, string][] = [['', 'Hepsi'], ['konu', 'Konular'], ['soru', 'Sorular'], ['sayfa', 'Not ve kanun'], ['kayit', 'Raporlar ve notlar']]
interface Uzak { anahtar: string; soru: SunucuSonucu[]; sayfa: SunucuSonucu[]; hata?: boolean }

// Bir sonuç açılıp geri dönülünce arama kaldığı yerden görünür.
const son = { q: '', tur: '' as Tur, ders: '', yil: '', durum: '' as SoruDurumu | '', uzak: undefined as Uzak | undefined }

export const soruGorunen = (id: string) => (id.startsWith('K-') ? `Kurs sorusu ${id.split('-').slice(2).join('-')}` : soruAdi(id))

export function Ara() {
  const { asil, icerik, tarih } = useOrtam()
  const k = useKayitlar()
  const [q, setQ] = useState(son.q)
  const [tur, setTur] = useState(son.tur)
  const [ders, setDers] = useState(son.ders)
  const [yil, setYil] = useState(son.yil)
  const [durum, setDurum] = useState(son.durum)
  const [uzak, setUzak] = useState(son.uzak)
  const [deneme, setDeneme] = useState(0)
  Object.assign(son, { q, tur, ders, yil, durum, uzak })

  const yerler = soruYerleri(asil)
  const yillar = useMemo(() => [...new Set([...yerler.values()].map((y) => y.yil).filter((y) => y !== undefined))].sort((a, b) => b - a), [yerler])
  const yeter = sade(q).trim().length >= 2
  const soruBak = !tur || tur === 'soru'
  const sayfaBak = (!tur || tur === 'sayfa') && !yil && !durum
  const anahtar = yeter && (soruBak || sayfaBak) ? JSON.stringify([q.trim(), soruBak, sayfaBak, ders, yil, durum && 1]) : ''

  useEffect(() => {
    if (!anahtar || (son.uzak?.anahtar === anahtar && !son.uzak.hata)) return
    let iptal = false
    const z = setTimeout(async () => {
      const o = { ders: ders || undefined, yil: Number(yil) || undefined }
      try {
        const [soru, sayfa] = await Promise.all([soruBak ? sunucuAra(q, 'soru', { ...o, sinir: durum ? 100 : SINIR }) : [], sayfaBak ? sunucuAra(q, 'sayfa', o) : []])
        if (!iptal) setUzak({ anahtar, soru, sayfa })
      } catch {
        if (!iptal) setUzak({ anahtar, soru: [], sayfa: [], hata: true })
      }
    }, 350)
    return () => {
      iptal = true
      clearTimeout(z)
    }
    // Anahtar aramayı etkileyen her şeyi taşır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar, deneme])

  const yalnizSoru = Boolean(yil || durum)
  const konular = useMemo(() => (yeter && !yalnizSoru && (!tur || tur === 'konu') ? konuAra(asil, q, ders || undefined) : []), [asil, q, ders, tur, yeter, yalnizSoru])
  const kayitlar = useMemo(() => (yeter && !yalnizSoru && !ders && (!tur || tur === 'kayit') ? kayitAra(k, q) : []), [k, q, ders, tur, yeter, yalnizSoru])
  const guncel = uzak?.anahtar === anahtar ? uzak : undefined
  const araniyor = Boolean(anahtar) && !guncel
  // Yazı yokken durum ya da yıl seçilirse sorular listelenir.
  const listele = !yeter && yalnizSoru && soruBak
  const sorular = useMemo(() => {
    const uyar = (id: string) => !durum || soruDurumu(k, id) === durum
    if (listele) return [...yerler.values()].filter((y) => uyar(y.id) && (!ders || y.ders === ders) && (!yil || y.yil === Number(yil))).map((y) => ({ id: y.id, konular: [y.konu], parca: '' }))
    return (guncel?.soru ?? []).filter((s) => uyar(s.id))
  }, [listele, guncel, yerler, k, durum, ders, yil])
  const sayfalar = guncel?.sayfa ?? []
  const bos = yeter && !araniyor && !guncel?.hata && !konular.length && !kayitlar.length && !sorular.length && !sayfalar.length

  const konuGunu = (kod: string) => {
    const g = icerik.gunler.filter((x) => x.tur === 'konu' && x.konular.some((y) => y.kod === kod))
    return g.find((x) => x.tarih >= tarih) ?? g.at(-1)
  }
  const gunTarihi = (id: string) => icerik.gunler.find((g) => g.id === id)?.tarih ?? id
  const konuAdi = (kod?: string) => (kod ? `${kod} ${asil.konular[kod]?.baslik ?? ''}` : '')

  return (
    <>
      <h1>Ara</h1>
      <form className="ara" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <input type="search" enterKeyHint="search" aria-label="Aranacak kelime" placeholder="Konu, madde, soru, not" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="dugmeler" role="group" aria-label="Nerede aransın">
          {TUR.map(([t, ad]) => <button key={t} type="button" className="ikincil" aria-pressed={tur === t} onClick={() => setTur(t)}>{ad}</button>)}
        </div>
        <div className="suzgec">
          <select aria-label="Ders" value={ders} onChange={(e) => setDers(e.target.value)}>
            <option value="">Bütün dersler</option>
            {Object.entries(icerik.program.dersler).map(([d, x]) => <option key={d} value={d}>{x.kisa}</option>)}
          </select>
          {soruBak && (
            <>
              <select aria-label="Sınav yılı" value={yil} onChange={(e) => setYil(e.target.value)}>
                <option value="">Bütün yıllar</option>
                {yillar.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select aria-label="Soru durumu" value={durum} onChange={(e) => setDurum(e.target.value as SoruDurumu | '')}>
                <option value="">Bütün sorular</option>
                {Object.entries(SORU_DURUMU).map(([d, y]) => <option key={d} value={d}>{y}</option>)}
              </select>
            </>
          )}
        </div>
      </form>

      <div role="status">
        {araniyor && <p>Aranıyor…</p>}
        {bos && <p>Sonuç bulunamadı. Daha az kelimeyle dene.</p>}
        {listele && !sorular.length && <p>Bu seçime uyan soru yok.</p>}
      </div>
      {guncel?.hata && (
        <p role="alert">Sorularda ve dosyalarda aranamadı, internet bağlantını kontrol et. <button className="ikincil" onClick={() => { setUzak(undefined); setDeneme((n) => n + 1) }}>Yeniden dene</button></p>
      )}

      {konular.length > 0 && (
        <Sonuclar ad="Konular" sayi={konular.length}>
          {konular.map((s) => {
            const g = konuGunu(s.kod)
            return <Sonuc key={s.kod} href={g ? konuYolu(g.id, s.kod) : '#/plan'} ad={`${s.kod} ${s.baslik}`} ek={g ? kisaTarih(g.tarih) : ''} parca={s.parca} />
          })}
        </Sonuclar>
      )}
      {sorular.length > 0 && (
        <Sonuclar ad="Çıkmış sorular" sayi={sorular.length} sinir={!listele && !durum}>
          {sorular.slice(0, 200).map((s) => {
            const y = yerler.get(s.id)
            const ad = soruGorunen(s.id)
            return (
              <Sonuc key={s.id} href={y ? dosyaYolu(y.gun, y.dosya, y.sayfa, 'ara') : '#/ara'} ad={ad} ek={konuAdi(y?.konu ?? s.konular[0])} parca={s.parca}>
                <SoruIsareti id={s.id} ad={ad} />
              </Sonuc>
            )
          })}
        </Sonuclar>
      )}
      {sorular.length > 200 && <p>İlk 200 soru gösteriliyor. Ders ya da yıl seçerek daralt.</p>}
      {sayfalar.length > 0 && (
        <Sonuclar ad="Not ve kanun sayfaları" sayi={sayfalar.length} sinir>
          {sayfalar.map((s) => <Sonuc key={s.id} href={dosyaYolu(s.hedef!.gun, s.hedef!.no, s.hedef!.sayfa, 'ara')} ad={s.baslik} ek={[konuAdi(s.konular[0]), `sayfa ${s.hedef!.sayfa}`].filter(Boolean).join(', ')} parca={s.parca} />)}
        </Sonuclar>
      )}
      {kayitlar.length > 0 && (
        <Sonuclar ad="Raporlar ve notlar" sayi={kayitlar.length}>
          {kayitlar.map((s, i) => <Sonuc key={i} href={gunYolu(s.gun)} ad={`${gunAy(gunTarihi(s.gun))}, ${s.tur === 'rapor' ? 'gün sonu raporu' : `${k.kisiler[s.kisi!] ?? ''} notu`}`} ek="" parca={s.parca} />)}
        </Sonuclar>
      )}
    </>
  )
}

function Sonuclar({ ad, sayi, sinir, children }: { ad: string; sayi: number; sinir?: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={ad}>
      <h2>{ad} <span className="soluk">({sinir && sayi >= SINIR ? `ilk ${SINIR}` : sayi})</span></h2>
      <ul className="sonuclar">{children}</ul>
    </section>
  )
}
function Sonuc({ href, ad, ek, parca, children }: { href: string; ad: string; ek: string; parca: string; children?: React.ReactNode }) {
  return (
    <li>
      <a href={href}><strong>{ad}</strong>{ek && <small>{ek}</small>}{parca && <span>{parca}</span>}</a>
      {children}
    </li>
  )
}
