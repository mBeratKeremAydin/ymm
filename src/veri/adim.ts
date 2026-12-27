import type { Gun, GunKonu } from './icerik'
import { degerOku, type Kayitlar } from './kayitTemel'

export interface Adim { anahtar: string; ad: string }
export type GunHali = 'bos' | 'yarim' | 'tamam'

export const konuAnahtari = (g: Gun, k: GunKonu) => `adim:${k.kaynak ?? g.id}:${k.kod}`

/** Günün yapılacakları, o günün içeriğinden çıkar. */
export function adimlar(g: Gun): Adim[] {
  const a = (id: string, ad: string) => ({ anahtar: `adim:${g.id}:${id}`, ad })
  if (g.tur === 'tatil' || !g.konular.length) return []
  if (g.tur === 'haftasonu') return [a('tekrar', 'Hafta tekrarı')]
  return [
    ...g.konular.map((k) => ({ anahtar: konuAnahtari(g, k), ad: `${k.kod} ${k.baslik}${k.bolum === 'ilk' ? ' (ilk bölüm)' : k.bolum === 'devam' ? ' (devamı)' : ''}` })),
    ...(g.sorular.length + g.kurs_sorulari.length ? [a('soru', 'Çıkmış sorular')] : []),
    a('rapor', 'Gün sonu raporu yüklendi'),
  ]
}

export const yapildi = (k: Kayitlar, anahtar: string) => degerOku(k, anahtar)?.t === true

export function gunHali(g: Gun, k: Kayitlar): GunHali {
  const a = adimlar(g)
  const n = a.filter((x) => yapildi(k, x.anahtar)).length
  return n === 0 ? 'bos' : n === a.length ? 'tamam' : 'yarim'
}
