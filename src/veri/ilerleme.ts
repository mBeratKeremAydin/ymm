import { gunHali, konuAnahtari, yapildi } from './adim'
import type { Gun, GunKonu, Icerik } from './icerik'
import type { Kayitlar } from './kayit'
import { hedefBak } from './plan'
import { gunEkle } from './takvim'

export const eksikKonular = (g: Gun, k: Kayitlar): GunKonu[] => g.konular.filter((x) => !yapildi(k, konuAnahtari(g, x)))

/** Tarihi geçmiş, konusu eksik kalmış ve atlanmamış ders günleri. Kamp ve isteğe bağlı tekrar sorulmaz. */
export const kacanGunler = (i: Icerik, k: Kayitlar, bugun: string) =>
  i.gunler.filter((g) => g.tur === 'konu' && g.tarih < bugun && !g.atlandi && eksikKonular(g, k).length > 0)

export function ilkBosHaftaSonu(i: Icerik, gun: Gun, bugun: string): string | undefined {
  for (let t = bugun; t <= i.program.bitis; t = gunEkle(t, 1)) {
    if ([0, 6].includes(new Date(`${t}T00:00:00Z`).getUTCDay()) && hedefBak(i, gun, t, bugun).tur === 'bos') return t
  }
  return undefined
}

/** Kaçan ders ilk sıraya girer, sonrakiler birer ders günü kayar, ilk boş hafta sonu günü fazlalığı alır. */
export function kaydir(i: Icerik, k: Kayitlar, gun: Gun, bugun: string): Record<string, string> | undefined {
  const son = ilkBosHaftaSonu(i, gun, bugun)
  if (!son) return undefined
  const kayan = i.gunler.filter((g) => g.tur === 'konu' && g.tarih >= bugun && g.tarih < son && !g.atlandi && gunHali(g, k) === 'bos')
  if (!kayan.length) return undefined
  const yer = [...kayan.map((g) => g.tarih), son]
  return Object.fromEntries([gun, ...kayan].map((g, n) => [g.id, yer[n]!]))
}

export interface DersIlerlemesi { ders: string; biten: number; toplam: number }
export function ilerleme(i: Icerik, k: Kayitlar, bugun: string) {
  // Bölünen konu ancak bütün bölümleri bitince sayılır.
  const konu = new Map<string, { bitti: boolean; son: string }>()
  for (const g of i.gunler) {
    if (g.tur !== 'konu') continue
    for (const x of g.konular) {
      const e = konu.get(x.kod)
      konu.set(x.kod, { bitti: (e?.bitti ?? true) && yapildi(k, konuAnahtari(g, x)), son: g.tarih })
    }
  }
  const hepsi = [...konu]
  const dersler = [...new Set(hepsi.map(([x]) => x[0]!))].map((ders): DersIlerlemesi => {
    const d = hepsi.filter(([x]) => x[0] === ders)
    return { ders, biten: d.filter(([, v]) => v.bitti).length, toplam: d.length }
  })
  const gun = (tur: Gun['tur']) => {
    const g = i.gunler.filter((x) => x.tur === tur && x.konular.length > 0)
    return { biten: g.filter((x) => gunHali(x, k) === 'tamam').length, toplam: g.length }
  }
  const gecen = hepsi.filter(([, v]) => v.son < bugun)
  return {
    dersler,
    konu: { biten: hepsi.filter(([, v]) => v.bitti).length, toplam: hepsi.length },
    /** Dünün sonuna kadar bitmesi planlanan konular */
    planlanan: { biten: gecen.filter(([, v]) => v.bitti).length, toplam: gecen.length },
    tekrar: gun('haftasonu'),
    kamp: gun('kamp'),
    atlanan: i.gunler.filter((g) => g.atlandi).length,
  }
}
