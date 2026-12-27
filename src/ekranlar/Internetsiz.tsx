import { useCallback, useEffect, useMemo, useState } from 'react'
import { mesgul } from '../veri/guncelle'
import { useKayitlar } from '../veri/kayit'
import { dosyalariIndir, dosyalariVer, haftalar, inenler, inenleriSil, paketAdresi, type HaftaPaketi } from '../veri/paket'
import { raporlar } from '../veri/rapor'
import { gunAy, gunEkle } from '../veri/takvim'
import { yedekHazirla } from '../veri/yedek'
import { mb, useOrtam } from './ortak'

export function Internetsiz() {
  const { icerik, tarih } = useOrtam()
  const siradaki = useMemo(() => haftalar(icerik).filter((h) => gunEkle(h.pazartesi, 6) >= tarih).slice(0, 2), [icerik, tarih])
  const [inen, setInen] = useState<Map<string, number>>()
  const [suren, setSuren] = useState<{ hafta: string; n: number; adet: number }>()
  const [hata, setHata] = useState('')
  const bak = useCallback(() => inenler().then(setInen), [])
  useEffect(() => void bak(), [bak])
  if (!inen) return null
  const kaplanan = [...inen.values()].reduce((a, b) => a + b, 0)

  async function indir(h: HaftaPaketi, eksik: HaftaPaketi['dosyalar']) {
    setHata('')
    setSuren({ hafta: h.pazartesi, n: 0, adet: eksik.length })
    const birak = mesgul('indir')
    try {
      await dosyalariIndir(eksik, (n) => setSuren({ hafta: h.pazartesi, n, adet: eksik.length }))
    } catch (e) {
      setHata((e as Error).name === 'QuotaExceededError' ? 'Cihazda yer kalmadı. İndirilen dosyaları silip yeniden dene.' : 'Dosyaların hepsi inmedi. İnternet bağlantını kontrol edip yeniden dene, inenler yeniden indirilmez.')
    }
    birak()
    setSuren(undefined)
    await bak()
  }

  return (
    <section aria-labelledby="internetsiz">
      <h2 id="internetsiz">İnternetsiz kullanım</h2>
      <p>İndirilen haftanın dosyaları internet yokken de açılır.</p>
      <ul className="adimlar">
        {siradaki.map((h) => {
          const eksik = h.dosyalar.filter((x) => !inen.has(paketAdresi(x.gun, x.d)))
          return (
            <li key={h.pazartesi} className="hafta-indir">
              <span>{gunAy(h.pazartesi)} haftası</span>
              {suren?.hafta === h.pazartesi ? (
                <span role="status">İndiriliyor, {suren.n}/{suren.adet}</span>
              ) : eksik.length ? (
                <button disabled={Boolean(suren)} aria-label={`${gunAy(h.pazartesi)} haftasını indir`} onClick={() => void indir(h, eksik)}>İndir ({mb(eksik.reduce((a, x) => a + x.d.boyut, 0))})</button>
              ) : (
                <span>✓ Cihazda</span>
              )}
            </li>
          )
        })}
      </ul>
      {hata && <p role="alert">{hata}</p>}
      {kaplanan > 0 && !suren && (
        <button className="ikincil" onClick={() => void inenleriSil().then(bak)}>İndirilen ders dosyalarını bu cihazdan sil ({mb(kaplanan)})</button>
      )}
    </section>
  )
}

export function Yedek() {
  const { tarih } = useOrtam()
  const k = useKayitlar()
  const [dosya, setDosya] = useState<File>()
  const [n, setN] = useState<number>()
  const [hata, setHata] = useState('')
  const adet = raporlar(k).length

  async function hazirla() {
    setHata('')
    setN(0)
    const birak = mesgul('yedek')
    try {
      setDosya(await yedekHazirla(k, tarih, setN))
    } catch {
      setHata('Yedek hazırlanamadı. İnternet bağlantını kontrol edip yeniden dene.')
    }
    birak()
    setN(undefined)
  }

  return (
    <section aria-labelledby="yedek">
      <h2 id="yedek">Yedek</h2>
      <p>İşaretler, notlar, plan değişiklikleri ve gün sonu raporları tek dosyada toplanır.</p>
      {dosya ? (
        <button onClick={() => dosyalariVer([dosya]).then(() => setDosya(undefined)).catch(() => setHata('Yedek kaydedilemedi.'))}>Yedeği kaydet ({mb(dosya.size)})</button>
      ) : (
        <button className="ikincil" disabled={n !== undefined} onClick={() => void hazirla()}>{n === undefined ? 'Yedek hazırla' : adet ? `Hazırlanıyor, ${n}/${adet} rapor` : 'Hazırlanıyor'}</button>
      )}
      {hata && <p role="alert">{hata}</p>}
    </section>
  )
}
