// Kayıtların biçimi ve okunuşu. Bildirim gönderen sunucu işlevi de bunu kullanır, tarayıcıya bağlı bir şey içermez.
export type Deger = Record<string, unknown>
export interface Kayit { anahtar: string; deger: Deger; kullanici: string; zaman: string }
export interface Bekleyen { deger: Deger; an: number }
export interface Kayitlar {
  satir: Record<string, Kayit>
  bekleyen: Record<string, Bekleyen>
  kisiler: Record<string, string>
}

export const degerOku = (k: Kayitlar, anahtar: string): Deger | undefined => k.bekleyen[anahtar]?.deger ?? k.satir[anahtar]?.deger

/** Gelen satırlardan yalnız eldekinden yeni olanlar alınır. */
export function birlestir(eski: Record<string, Kayit>, gelen: Kayit[]): Record<string, Kayit> {
  const yeni = gelen.filter((g) => {
    const e = eski[g.anahtar]
    return !e || Date.parse(g.zaman) > Date.parse(e.zaman)
  })
  return yeni.length ? { ...eski, ...Object.fromEntries(yeni.map((y) => [y.anahtar, y])) } : eski
}
