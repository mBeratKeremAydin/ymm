import type { Gun, Icerik } from './icerik'

const GUN_MS = 86_400_000

/** Cihazın saat dilimi ne olursa olsun Türkiye'deki tarih. */
export const bugunTarih = (an = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(an)

const utc = (t: string) => Date.parse(`${t}T00:00:00Z`)
export const gunFarki = (a: string, b: string) => Math.round((utc(b) - utc(a)) / GUN_MS)
export const gunEkle = (t: string, n: number) => new Date(utc(t) + n * GUN_MS).toISOString().slice(0, 10)

const bicim = (secenek: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', ...secenek })
  return (t: string) => f.format(utc(t))
}
export const uzunTarih = bicim({ day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })
export const kisaTarih = bicim({ day: 'numeric', month: 'long', weekday: 'long' })
export const gunAdi = bicim({ weekday: 'long' })
export const gunAy = bicim({ day: 'numeric', month: 'long' })
export const ayAdi = bicim({ month: 'long', year: 'numeric' })

export const kapsar = (g: Gun, t: string) => t >= g.tarih && t <= (g.bitis ?? g.tarih)

export interface Durum {
  /** Bugüne denk gelen kayıt (tatil ve hafta sonu dahil). */
  bugun?: Gun
  /** Aynı güne düşen diğerleri, örneğin hafta sonuna taşınmış dersin yanındaki tekrar. */
  ayrica: Gun[]
  /** Bugünden sonraki ilk zorunlu çalışma günü. */
  siradaki?: Gun
  sinavaKalan: number
}

const ILK_SINAV_FARKI = 1 // Sınavlar programın son gününün ertesi günü başlıyor.

export function durumBul(i: Icerik, tarih: string): Durum {
  const [bugun, ...ayrica] = i.gunler.filter((g) => kapsar(g, tarih)).sort((a, b) => Number(a.tur === 'haftasonu') - Number(b.tur === 'haftasonu'))
  return {
    bugun,
    ayrica,
    siradaki: i.gunler.find((g) => g.tarih > tarih && (g.tur === 'konu' || g.tur === 'kamp')),
    sinavaKalan: gunFarki(tarih, gunEkle(i.program.bitis, ILK_SINAV_FARKI)),
  }
}

export function neZaman(hedef: string, tarih: string) {
  const f = gunFarki(tarih, hedef)
  return f === 0 ? 'Bugün' : f === 1 ? 'Yarın' : f === -1 ? 'Dün' : f > 0 ? `${f} gün sonra` : `${-f} gün önce`
}

export const saatYaz = (s: number) => `${s.toLocaleString('tr-TR')} saat`

/** "G2026-1#1.C-3" → "2026/1, soru 1.C-3" */
export function soruAdi(id: string) {
  const m = /^[A-Z](\d{4})-(\d)([^#]*)#(.+)$/.exec(id)
  return m ? `${m[1]}/${m[2]}${m[3]}, soru ${m[4]}` : id
}

/** Türkiye saatiyle "14.32" */
export const saatDakika = (an: number | string) =>
  new Date(an).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).replace(':', '.')
/** Türkiye saatiyle "28 Aralık 14.32" */
export const zamanYaz = (an: string) => `${gunAy(bugunTarih(new Date(an)))} ${saatDakika(an)}`
