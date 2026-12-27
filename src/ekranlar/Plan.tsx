import { useState } from 'react'
import type { Gun } from '../veri/icerik'
import { useKayitlar } from '../veri/kayit'
import { ayAdi, gunEkle, gunFarki, kisaTarih } from '../veri/takvim'
import { gundekiler } from '../veri/plan'
import { gunYolu } from '../yol'
import { GunListesi } from './Bugun'
import { Degisiklikler } from './Duzenle'
import { gunBasligi, gunIsareti, gunRengi, ATLANDI, HAL, useOrtam } from './ortak'

const HAFTA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const haftaGunu = (t: string) => (new Date(`${t}T00:00:00Z`).getUTCDay() + 6) % 7

function Ay({ ay, gunler }: { ay: string; gunler: Gun[] }) {
  const kayitlar = useKayitlar()
  const { icerik, tarih } = useOrtam()
  const ilk = `${ay}-01`
  const sonraki = gunEkle(ilk, 32).slice(0, 7) + '-01'
  const { baslangic } = icerik.program
  // Program ayın ortasında başlıyorsa önceki boş haftalar gösterilmez.
  const bas = baslangic.startsWith(ay) ? Math.max(0, gunFarki(ilk, baslangic) - haftaGunu(baslangic)) : 0
  const kutular = Array.from({ length: gunFarki(ilk, sonraki) - bas }, (_, i) => gunEkle(ilk, bas + i))
  return (
    <div className="ay">
      <h3>{ayAdi(ilk)}</h3>
      <div className="takvim">
        {HAFTA.map((h) => <span key={h} className="hafta">{h}</span>)}
        {kutular.map((t, i) => {
          // Hafta sonu tekrarı yalnız cumartesi gösterilir. Aynı güne düşen ders önde gelir.
          const g = gundekiler(gunler, t).find((x) => x.tur === 'tatil' || x.tarih === t)
          const stil = i === 0 ? { gridColumnStart: haftaGunu(t) + 1 } : undefined
          const sinif = t === tarih ? 'simdi' : ''
          const no = Number(t.slice(8))
          if (!g || g.tur === 'tatil') return <span key={t} className={`${sinif} ${g ? 'tatil' : ''}`} style={stil} title={g?.etiket}>{no}</span>
          const kisa = g.tur === 'haftasonu' ? 'Tekrar' : g.ders.length > 1 ? 'Hepsi' : g.ders[0] && icerik.program.dersler[g.ders[0]]!.kisa
          const isaret = gunIsareti(g, kayitlar, tarih)
          return (
            <a key={t} href={gunYolu(g.id)} className={`${sinif} ${g.tur}`} aria-label={`${kisaTarih(t)}, ${gunBasligi(icerik, g)}${isaret ? `, ${isaret.ad}` : ''}`} style={{ ...stil, ['--ders' as string]: gunRengi(icerik, g) }}>
              {no}{isaret && ` ${isaret.isaret}`}
              <small>{kisa}</small>
            </a>
          )
        })}
      </div>
    </div>
  )
}

export function Plan() {
  const { icerik } = useOrtam()
  const [gorunum, setGorunum] = useState<'takvim' | 'liste' | 'degisiklik'>('takvim')
  const [ders, setDers] = useState('')
  const aylar = [...new Set(icerik.gunler.map((g) => g.tarih.slice(0, 7)))]
  const suzulen = icerik.gunler.filter((g) => !ders || g.ders.includes(ders))
  return (
    <>
      <h1>Plan</h1>
      <div className="secenekler">
        <div role="group" aria-label="Görünüm">
          <button aria-pressed={gorunum === 'takvim'} onClick={() => setGorunum('takvim')}>Takvim</button>
          <button aria-pressed={gorunum === 'liste'} onClick={() => setGorunum('liste')}>Liste</button>
          <button aria-pressed={gorunum === 'degisiklik'} onClick={() => setGorunum('degisiklik')}>Değişiklikler</button>
        </div>
        {gorunum !== 'degisiklik' && <label>
          <span>Ders</span>
          <select value={ders} onChange={(e) => setDers(e.target.value)}>
            <option value="">Hepsi</option>
            {Object.entries(icerik.program.dersler).map(([k, d]) => <option key={k} value={k}>{d.kisa}</option>)}
          </select>
        </label>}
      </div>
      {gorunum === 'takvim' && <p className="soluk">{[...Object.values(HAL), ATLANDI].map((h) => `${h.isaret} ${h.ad}`).join('   ')}</p>}
      {gorunum === 'degisiklik' && <Degisiklikler />}
      {gorunum !== 'degisiklik' && aylar.map((ay) => {
        const g = suzulen.filter((x) => x.tarih.startsWith(ay) || (x.tur === 'tatil' && x.bitis?.startsWith(ay)))
        if (gorunum === 'takvim') return <Ay key={ay} ay={ay} gunler={g} />
        return g.length > 0 && (
          <section key={ay}>
            <h2>{ayAdi(`${ay}-01`)}</h2>
            <GunListesi gunler={g} />
          </section>
        )
      })}
    </>
  )
}
