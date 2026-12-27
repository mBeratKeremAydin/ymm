import { useEffect, useSyncExternalStore } from 'react'

const dinle = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}
const oku = () => location.hash.replace(/^#/, '') || '/'

export interface Yol { parca: string[]; sorgu: URLSearchParams; ham: string }

export function useYol(): Yol {
  const ham = useSyncExternalStore(dinle, oku)
  const [yol, sorgu] = ham.split('?')
  return { ham, parca: yol!.split('/').filter(Boolean), sorgu: new URLSearchParams(sorgu) }
}

const konum = new Map<string, number>()
/** Geri dönünce sayfa kaldığı yerden açılır. */
export function useKonum(ham: string) {
  useEffect(() => {
    scrollTo(0, konum.get(ham) ?? 0)
    const kaydet = () => konum.set(ham, scrollY)
    addEventListener('scroll', kaydet, { passive: true })
    return () => removeEventListener('scroll', kaydet)
  }, [ham])
}

export const gunYolu = (t: string) => `#/gun/${t}`
export const dosyaYolu = (t: string, no: number, sayfa = 1) => `#/gun/${t}/dosya/${no}${sayfa > 1 ? `?s=${sayfa}` : ''}`
