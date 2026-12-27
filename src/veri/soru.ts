// Çıkmış soruların takibi. İşaret soruya aittir; soru hangi günde görünürse görünsün aynıdır.
import { degerOku, type Kayitlar } from './kayitTemel'
import type { Icerik } from './icerik'

export type SoruDurumu = 'yaptim' | 'zorlandim' | 'tekrar'
export const SORU_DURUMU: Record<SoruDurumu, string> = { yaptim: 'Yaptım', zorlandim: 'Zorlandım', tekrar: 'Tekrar bak' }

export const soruAnahtari = (id: string) => `soru:${id}`
export const kursSoruId = (s: { konu: string; no: string }) => `K-${s.konu}-${s.no}`
export const soruDurumu = (k: Kayitlar, id: string) => degerOku(k, soruAnahtari(id))?.d as SoruDurumu | null | undefined

export interface SoruYeri { id: string; konu: string; ders: string; yil?: number; gun: string; dosya: number; sayfa: number }

const sakli = new WeakMap<Icerik, Map<string, SoruYeri>>()
/** Her sorunun açılacağı yer: önce ders günündeki dosya, orada yoksa kamptaki. */
export function soruYerleri(asil: Icerik): Map<string, SoruYeri> {
  const var_ = sakli.get(asil)
  if (var_) return var_
  const m = new Map<string, SoruYeri>()
  const ekle = (y: SoruYeri) => m.has(y.id) || m.set(y.id, y)
  for (const tur of ['konu', 'kamp', 'haftasonu'])
    for (const g of asil.gunler) {
      if (g.tur !== tur) continue
      for (const s of g.sorular) ekle({ id: s.id, konu: s.konu, ders: s.id[0]!, yil: Number(s.id.slice(1, 5)) || undefined, gun: g.id, dosya: s.dosya, sayfa: s.sayfa })
      for (const s of g.kurs_sorulari) ekle({ id: kursSoruId(s), konu: s.konu, ders: s.konu[0]!, gun: g.id, dosya: s.dosya, sayfa: s.sayfa })
    }
  sakli.set(asil, m)
  return m
}

export interface SoruSayim { toplam: number; yaptim: number; zorlandim: number; tekrar: number }
export function soruSayimi(asil: Icerik, k: Kayitlar): Record<string, SoruSayim> {
  const s: Record<string, SoruSayim> = {}
  for (const y of soruYerleri(asil).values()) {
    const d = (s[y.ders] ??= { toplam: 0, yaptim: 0, zorlandim: 0, tekrar: 0 })
    d.toplam++
    const x = soruDurumu(k, y.id)
    if (x) d[x]++
  }
  return s
}
