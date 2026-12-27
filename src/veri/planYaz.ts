import { kayitYaz } from './kayit'
import type { Islem, KayitliIslem } from './plan'

export function islemYaz(i: Omit<Islem, 'an'>): string {
  const anahtar = `plan:${crypto.randomUUID()}`
  kayitYaz(anahtar, { ...i, an: Date.now() })
  return anahtar
}
export function geriAl({ anahtar, ...i }: KayitliIslem, kim: string) {
  kayitYaz(anahtar, { ...i, geri: kim })
}
