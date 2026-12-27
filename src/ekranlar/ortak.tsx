import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Uye } from '../veri/baglanti'
import type { Gun, Icerik } from '../veri/icerik'

export interface Ortam { icerik: Icerik; tarih: string; uye: Uye }
export const OrtamBaglami = createContext<Ortam | null>(null)
export const useOrtam = () => useContext(OrtamBaglami)!

export const TUR_ADI = { konu: 'Ders günü', haftasonu: 'Genel tekrar', kamp: 'Kamp', tatil: 'Tatil' } as const

export const gunRengi = (i: Icerik, g: Gun) => (g.ders.length === 1 ? i.program.dersler[g.ders[0]!]?.renk : undefined) ?? '#12355b'

export function gunBasligi(i: Icerik, g: Gun) {
  if (g.tur === 'tatil') return g.etiket
  const ders = g.ders.length === 1 ? (g.ders_adi ?? g.ders[0]!) : g.ders.length > 3 ? 'Bütün dersler' : g.ders.map((d) => i.program.dersler[d]?.kisa ?? d).join(', ')
  return g.tur === 'haftasonu' ? `Genel tekrar: ${ders}` : ders
}

export function Kopyala({ metin, children }: { metin: string; children: ReactNode }) {
  const [durum, setDurum] = useState<'' | 'tamam' | 'olmadi'>('')
  async function kopyala() {
    try {
      await navigator.clipboard.writeText(metin)
      setDurum('tamam')
    } catch {
      setDurum('olmadi')
    }
    setTimeout(() => setDurum(''), 4000)
  }
  return (
    <>
      <button onClick={() => void kopyala()}>{durum === 'tamam' ? 'Kopyalandı' : children}</button>
      {durum === 'olmadi' && <p role="alert">Kopyalanamadı. Metni açıp elle seçerek kopyala.</p>}
    </>
  )
}
