import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Uye } from '../veri/baglanti'
import { adimlar, gunHali } from '../veri/adim'
import type { Gun, Icerik } from '../veri/icerik'
import type { Kayitlar } from '../veri/kayit'

/** `icerik` düzenlemeler uygulanmış plan, `asil` ilk hâli. */
export interface Ortam { asil: Icerik; icerik: Icerik; tarih: string; uye: Uye }
export const OrtamBaglami = createContext<Ortam | null>(null)
export const useOrtam = () => useContext(OrtamBaglami)!

export const mb = (b: number) => (b < 100_000 ? '0,1' : (b / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })) + ' MB'

export const TUR_ADI = { konu: 'Ders günü', haftasonu: 'Genel tekrar', kamp: 'Kamp', tatil: 'Tatil' } as const

export const HAL = { tamam: { isaret: '✓', ad: 'Yapıldı' }, yarim: { isaret: '◐', ad: 'Yarım' }, bos: { isaret: '○', ad: 'Yapılmadı' } } as const

export const ATLANDI = { isaret: '»', ad: 'Atlandı' } as const

/** Yapılan her gün, geçmişte kalan boş günler de işaretlenir. Hafta sonu tekrarı isteğe bağlıdır. */
export function gunIsareti(g: Gun, k: Kayitlar, bugun: string) {
  if (!adimlar(g).length) return undefined
  if (g.atlandi) return ATLANDI
  const h = gunHali(g, k)
  return h !== 'bos' || (g.tur !== 'haftasonu' && g.tarih < bugun) ? HAL[h] : undefined
}

export const gunRengi = (i: Icerik, g: Gun) => (g.ders.length === 1 ? i.program.dersler[g.ders[0]!]?.renk : undefined) ?? '#12355b'

export const gunKisa = (i: Icerik, g: Gun) => g.ders.map((d) => i.program.dersler[d]?.kisa ?? d).join(', ')

export function gunBasligi(i: Icerik, g: Gun) {
  if (g.tur === 'tatil') return g.etiket
  if (!g.konular.length) return 'Bu günün konuları başka günlere taşındı'
  const ders = g.ders.length === 1 ? (g.ders_adi ?? g.ders[0]!) : g.ders.length > 3 ? 'Bütün dersler' : gunKisa(i, g)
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
