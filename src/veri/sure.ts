// Çalışma sayacı. Her başlat-durdur ayrı kayıttır; durdurulmamış kayıt hâlâ işliyor demektir.
import { degerOku, type Kayitlar } from './kayit'
import { bugunTarih, gunEkle } from './takvim'

export interface Sure { anahtar: string; bas: number; bit?: number }

export function sureler(k: Kayitlar): Sure[] {
  const ad = new Set([...Object.keys(k.satir), ...Object.keys(k.bekleyen)].filter((a) => a.startsWith('sure:')))
  return [...ad]
    .map((anahtar) => ({ ...(degerOku(k, anahtar) as { bas: number; bit?: number; sil?: boolean }), anahtar }))
    .filter((s) => !s.sil)
    .sort((a, b) => a.bas - b.bas)
}

/** Çakışan kayıtlar (iki cihazda birden açılan sayaç) bir kez sayılır. */
export function toplamMs(liste: Sure[], simdi: number): number {
  let toplam = 0
  let son = 0
  for (const s of [...liste].sort((a, b) => a.bas - b.bas)) {
    const bit = s.bit ?? simdi
    toplam += Math.max(0, bit - Math.max(s.bas, son))
    son = Math.max(son, bit)
  }
  return toplam
}
export const sureTarihi = (s: Sure) => bugunTarih(new Date(s.bas))
export const sureYaz = (ms: number) => {
  const d = Math.floor(ms / 60_000)
  return d < 60 ? `${d} dk` : `${Math.floor(d / 60)} sa${d % 60 ? ` ${d % 60} dk` : ''}`
}
/** Son yedi günün süreleri, eskiden yeniye. */
export const sonYediGun = (liste: Sure[], bugun: string, simdi: number) =>
  Array.from({ length: 7 }, (_, i) => gunEkle(bugun, i - 6)).map((tarih) => ({ tarih, ms: toplamMs(liste.filter((s) => sureTarihi(s) === tarih), simdi) }))
