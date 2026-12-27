import type { Gun } from './icerik'
import { degerOku, type Kayitlar } from './kayit'

export interface Adim { anahtar: string; ad: string }
export type GunHali = 'bos' | 'yarim' | 'tamam'

/** Günün yapılacakları, o günün içeriğinden çıkar. */
export function adimlar(g: Gun): Adim[] {
  const a = (id: string, ad: string, gun = g.id) => ({ anahtar: `adim:${gun}:${id}`, ad })
  if (g.tur === 'tatil' || !g.konular.length) return []
  if (g.tur === 'haftasonu') return [a('tekrar', 'Hafta tekrarı')]
  return [
    ...g.konular.map((k) => a(k.kod, `${k.kod} ${k.baslik}${k.bolum === 'ilk' ? ' (ilk bölüm)' : k.bolum === 'devam' ? ' (devamı)' : ''}`, k.kaynak)),
    ...(g.sorular.length + g.kurs_sorulari.length ? [a('soru', 'Çıkmış sorular')] : []),
    a('rapor', 'Gün sonu raporu alındı'),
  ]
}

export const yapildi = (k: Kayitlar, anahtar: string) => degerOku(k, anahtar)?.t === true

export function gunHali(g: Gun, k: Kayitlar): GunHali {
  const a = adimlar(g)
  const n = a.filter((x) => yapildi(k, x.anahtar)).length
  return n === 0 ? 'bos' : n === a.length ? 'tamam' : 'yarim'
}
