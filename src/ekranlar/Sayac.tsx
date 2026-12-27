import { useEffect, useState } from 'react'
import { kayitYaz, useKayitlar } from '../veri/kayit'
import { sureler, sureTarihi, sureYaz, toplamMs, type Sure } from '../veri/sure'
import { bugunTarih, saatDakika } from '../veri/takvim'
import { useOrtam } from './ortak'

const UZUN = 6 * 3_600_000

export function useSimdi() {
  const [simdi, setSimdi] = useState(() => Date.now())
  useEffect(() => {
    const bak = () => setSimdi(Date.now())
    const z = setInterval(bak, 10_000)
    document.addEventListener('visibilitychange', bak)
    return () => {
      clearInterval(z)
      document.removeEventListener('visibilitychange', bak)
    }
  }, [])
  return simdi
}

const durdur = (s: Sure, bit: number) => kayitYaz(s.anahtar, { bas: s.bas, bit: Math.max(s.bas, bit) })

/** Açık unutulan sayaçta bitiş saati sorulur, saatler boşuna sayılmaz. */
function UnutulanSayac({ s }: { s: Sure }) {
  const [saat, setSaat] = useState('')
  const gun = sureTarihi(s)
  const bit = saat ? Date.parse(`${gun}T${saat}:00+03:00`) : NaN
  const gecerli = bit > s.bas && bit <= Date.now()
  return (
    <div className="uyari">
      <p>Sayaç {saatDakika(s.bas)} saatinden beri açık. Çalışma kaçta bitti?</p>
      <div className="dugmeler">
        <input type="time" aria-label="Bitiş saati" value={saat} onChange={(e) => setSaat(e.target.value)} />
        <button disabled={!gecerli} onClick={() => durdur(s, bit)}>Bitişi kaydet</button>
        <button className="ikincil" onClick={() => kayitYaz(s.anahtar, { bas: s.bas, sil: true })}>Bu kaydı sil</button>
      </div>
    </div>
  )
}

export function Sayac() {
  const { uye } = useOrtam()
  const hepsi = sureler(useKayitlar())
  const cizim = useSimdi()
  const simdi = Math.max(cizim, Date.now())
  const bugun = bugunTarih(new Date(simdi))
  const acik = hepsi.filter((s) => s.bit === undefined)
  const unutulan = acik.filter((s) => simdi - s.bas > UZUN || sureTarihi(s) !== bugun)
  const isleyen = acik.filter((s) => !unutulan.includes(s))
  const bugunku = hepsi.filter((s) => sureTarihi(s) === bugun && !unutulan.includes(s))
  const calisan = uye.rol === 'calisan'
  if (!calisan && !bugunku.length) return null
  return (
    <section className="sayac" aria-label="Çalışma süresi">
      <p>
        Bugün çalışılan <strong>{sureYaz(toplamMs(bugunku, simdi))}</strong>
        {isleyen[0] && <small> {saatDakika(isleyen[0].bas)} saatinden beri sürüyor</small>}
      </p>
      {calisan && !unutulan.length &&
        (isleyen.length ? (
          <button onClick={() => isleyen.forEach((s) => durdur(s, Date.now()))}>Durdur</button>
        ) : (
          <button onClick={() => kayitYaz(`sure:${crypto.randomUUID()}`, { bas: Date.now() })}>{bugunku.length ? 'Devam et' : 'Çalışmayı başlat'}</button>
        ))}
      {calisan && unutulan.map((s) => <UnutulanSayac key={s.anahtar} s={s} />)}
      {calisan && bugunku.some((s) => s.bit) && (
        <details>
          <summary>Bugünkü kayıtlar</summary>
          <ul>
            {bugunku.filter((s) => s.bit).map((s) => (
              <li key={s.anahtar}>
                <span>{saatDakika(s.bas)} – {saatDakika(s.bit!)}, {sureYaz(s.bit! - s.bas)}</span>
                <button className="ikincil" onClick={() => kayitYaz(s.anahtar, { bas: s.bas, bit: s.bit, sil: true })}>Sil</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
