import { useEffect, useId, useRef, useState } from 'react'
import { adimlar, yapildi } from '../veri/adim'
import type { Gun } from '../veri/icerik'
import { degerOku, kayitYaz, useKayitlar, type Kayitlar } from '../veri/kayit'
import { mesgul } from '../veri/guncelle'
import { raporlar } from '../veri/rapor'
import { tekrarAnahtari, tekrarCevabi } from '../veri/hatirlatma'
import { zamanYaz } from '../veri/takvim'
import { useOrtam } from './ortak'

function Kim({ k, anahtar }: { k: Kayitlar; anahtar: string }) {
  if (k.bekleyen[anahtar]) return <small>Bu cihazda, internet gelince gönderilecek</small>
  const s = k.satir[anahtar]
  return s ? <small>{k.kisiler[s.kullanici] ?? ''} {zamanYaz(s.zaman)}</small> : null
}

export function Yapilacaklar({ gun }: { gun: Gun }) {
  const k = useKayitlar()
  const liste = adimlar(gun)
  const biten = liste.filter((a) => yapildi(k, a.anahtar)).length
  return (
    <section aria-labelledby="yapilacak">
      <h2 id="yapilacak">Yapılacaklar <span className="soluk">({biten}/{liste.length})</span></h2>
      <ul className="adimlar">
        {liste.map((a) => {
          const t = yapildi(k, a.anahtar)
          return (
            <li key={a.anahtar}>
              <label>
                <input type="checkbox" checked={t} onChange={() => kayitYaz(a.anahtar, { t: !t })} />
                <span>{a.ad}{t && <Kim k={k} anahtar={a.anahtar} />}</span>
              </label>
            </li>
          )
        })}
      </ul>
      {gun.gun_sonu_promptu && !raporlar(k, gun.id).length && (
        <button className="ikincil" onClick={() => document.getElementById('rapor-yukle')?.scrollIntoView({ block: 'center' })}>Raporu yükle</button>
      )}
    </section>
  )
}

function NotYaz({ anahtar }: { anahtar: string }) {
  const k = useKayitlar()
  const id = useId()
  const kayitli = String(degerOku(k, anahtar)?.m ?? '')
  // Yazarken başka cihazdan gelen metin yazılanı silmesin.
  const [taslak, setTaslak] = useState<string>()
  const son = useRef<string>(undefined)
  son.current = taslak

  useEffect(() => {
    if (taslak === undefined) return
    const birak = mesgul('not')
    const z = setTimeout(() => {
      kayitYaz(anahtar, { m: taslak })
      setTaslak(undefined)
    }, 1000)
    return () => {
      clearTimeout(z)
      birak()
    }
  }, [taslak, anahtar])

  useEffect(() => {
    const yaz = () => {
      if (son.current === undefined) return
      kayitYaz(anahtar, { m: son.current })
      son.current = undefined
      setTaslak(undefined)
    }
    // Telefon uygulamayı arka planda kapatabilir, yazılan kaybolmasın.
    const gizlendi = () => document.visibilityState === 'hidden' && yaz()
    document.addEventListener('visibilitychange', gizlendi)
    return () => {
      document.removeEventListener('visibilitychange', gizlendi)
      yaz()
    }
  }, [anahtar])

  return (
    <>
      <label htmlFor={id}>Senin notun</label>
      <textarea id={id} rows={4} maxLength={8000} value={taslak ?? kayitli} onChange={(e) => setTaslak(e.target.value)} />
      <p className="not-durum" role="status">{taslak !== undefined ? <small>Yazılıyor…</small> : degerOku(k, anahtar) && <Kim k={k} anahtar={anahtar} />}</p>
    </>
  )
}

/** Hafta sonu tekrarı isteğe bağlıdır, her hafta sorulur. */
export function TekrarSorusu({ gun }: { gun: Gun }) {
  const k = useKayitlar()
  const cevap = tekrarCevabi(k, gun)
  if (yapildi(k, `adim:${gun.id}:tekrar`)) return null
  const yaz = (c: 'evet' | 'hayir' | null) => kayitYaz(tekrarAnahtari(gun), { c })
  return (
    <section className="kacan" aria-label="Genel tekrar sorusu">
      {cevap ? (
        <>
          <p>{cevap === 'evet' ? 'Bu hafta genel tekrar yapılacak.' : 'Bu hafta genel tekrar yapılmayacak.'} <Kim k={k} anahtar={tekrarAnahtari(gun)} /></p>
          <button className="ikincil" onClick={() => yaz(null)}>Cevabı değiştir</button>
        </>
      ) : (
        <>
          <h2>Bu hafta genel tekrar yapılacak mı?</h2>
          <div className="dugmeler">
            <button onClick={() => yaz('evet')}>Evet, yapılacak</button>
            <button className="ikincil" onClick={() => yaz('hayir')}>Bu hafta geç</button>
          </div>
        </>
      )}
    </section>
  )
}

export function Notlar({ gun }: { gun: Gun }) {
  const { uye } = useOrtam()
  const k = useKayitlar()
  const onek = `not:${gun.id}:`
  const benim = onek + uye.kullanici
  const diger = Object.values(k.satir).filter((s) => s.anahtar.startsWith(onek) && s.anahtar !== benim && s.deger.m)
  return (
    <section aria-labelledby="notlar" className="notlar">
      <h2 id="notlar">Günün notu</h2>
      <NotYaz key={benim} anahtar={benim} />
      {diger.map((s) => (
        <div key={s.anahtar} className="diger-not">
          <strong>{k.kisiler[s.kullanici] ?? 'Diğer not'}</strong>
          <p>{String(s.deger.m)}</p>
          <Kim k={k} anahtar={s.anahtar} />
        </div>
      ))}
    </section>
  )
}
