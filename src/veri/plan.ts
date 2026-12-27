// Plan düzenleme. Asıl program değişmez; her değişiklik ayrı bir işlem olarak saklanır ve sırayla üzerine uygulanır.
import type { Gun, GunKonu, Icerik } from './icerik'
import { degerOku, kayitYaz, type Kayitlar } from './kayit'
import { promptUyarla } from './prompt'
import { kapsar } from './takvim'

export interface Saat { bas: string; bit: string }
export interface Islem {
  an: number
  kim: string
  yazi: string
  /** Günün asıl tarihi → yeni tarihi */
  gun?: Record<string, string>
  saat?: Record<string, Saat>
  /** "asıl gün:konu kodu" → hangi güne, kaç saat */
  konu?: Record<string, { g?: string; s?: number }>
  /** Yapılmadan geçilen gün */
  atla?: Record<string, true>
  /** Geri alındıysa geri alan kişi */
  geri?: string
}
export interface KayitliIslem extends Islem { anahtar: string }

export const VARSAYILAN: Saat = { bas: '10:00', bit: '16:00' }
export const genelSaat = (k: Kayitlar): Saat => ({ ...VARSAYILAN, ...(degerOku(k, 'ayar:saat') as Partial<Saat> | undefined) })
export const saatYazisi = (s: Saat, ara = ' – ') => `${s.bas}${ara}${s.bit}`.replaceAll(':', '.')

export function islemler(k: Kayitlar): KayitliIslem[] {
  const ad = new Set([...Object.keys(k.satir), ...Object.keys(k.bekleyen)].filter((a) => a.startsWith('plan:')))
  return [...ad]
    .map((anahtar) => ({ ...(degerOku(k, anahtar) as unknown as Islem), anahtar }))
    .sort((a, b) => a.an - b.an || (a.anahtar < b.anahtar ? -1 : 1))
}

export function islemYaz(i: Omit<Islem, 'an'>): string {
  const anahtar = `plan:${crypto.randomUUID()}`
  kayitYaz(anahtar, { ...i, an: Date.now() })
  return anahtar
}
export function geriAl({ anahtar, ...i }: KayitliIslem, kim: string) {
  kayitYaz(anahtar, { ...i, geri: kim })
}

const TUR_SIRASI = { konu: 0, kamp: 1, haftasonu: 2, tatil: 3 }
const sirala = (a: Gun, b: Gun) => (a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : TUR_SIRASI[a.tur] - TUR_SIRASI[b.tur])
/** O tarihe düşen günler, önce ders. */
export const gundekiler = (gunler: Gun[], tarih: string) => gunler.filter((g) => kapsar(g, tarih)).sort((a, b) => TUR_SIRASI[a.tur] - TUR_SIRASI[b.tur])

export function planUygula(asil: Icerik, hepsi: Islem[], genel: Saat = VARSAYILAN): Icerik {
  const gecerli = hepsi.filter((i) => !i.geri)
  const tarih: Record<string, string> = Object.assign({}, ...gecerli.map((i) => i.gun))
  const saat: Record<string, Saat> = Object.assign({}, ...gecerli.map((i) => i.saat))
  const atla: Record<string, true> = Object.assign({}, ...gecerli.map((i) => i.atla))
  const konu: Record<string, { g?: string; s?: number }> = {}
  for (const i of gecerli) for (const [a, d] of Object.entries(i.konu ?? {})) konu[a] = { ...konu[a], ...d }

  const kaynakGun = new Map(asil.gunler.map((g) => [g.tarih, g]))
  const parcalar = asil.gunler
    .filter((g) => g.tur === 'konu')
    .flatMap((g) =>
      g.konular.map((k) => {
        const d = konu[`${g.tarih}:${k.kod}`]
        const hedef = d?.g && kaynakGun.get(d.g)?.tur === 'konu' ? d.g : g.tarih
        return { hedef, parca: { ...k, kaynak: g.tarih, net_saat: d?.s ?? k.net_saat } as GunKonu }
      }),
    )
  const ders = (kodlar: string[]) => {
    const d = [...new Set(kodlar.map((k) => k[0]!))]
    return { ders: d, ders_adi: d.map((x) => asil.program.dersler[x]?.ad ?? x).join(', ') }
  }

  const gunler = asil.gunler.map((g): Gun => {
    const id = g.tarih
    const ortak = { ...g, id, tarih: tarih[id] ?? id, saat: saat[id] ?? genel, ...(atla[id] && { atlandi: true }), konular: g.konular.map((k) => ({ ...k, kaynak: id })) }
    if (g.tur !== 'konu') return ortak
    // Kendi konuları asıl sırasında kalır, başka günden gelenler sona eklenir.
    const benim = parcalar.filter((p) => p.hedef === id).map((p) => p.parca)
    const konular = [...benim.filter((k) => k.kaynak === id), ...benim.filter((k) => k.kaynak !== id)]
    if (konular.length === g.konular.length && konular.every((k) => k.kaynak === id)) return { ...ortak, konular }
    const giden = new Set(g.konular.filter((k) => !konular.some((x) => x.kaynak === id && x.kod === k.kod)).map((k) => k.kod))
    const gelen = konular.filter((k) => k.kaynak !== id)
    const topla = <T extends { konu: string }>(sec: (x: Gun) => T[]): T[] => [
      ...sec(g).filter((x) => !giden.has(x.konu)),
      ...gelen.flatMap((k) => sec(kaynakGun.get(k.kaynak!)!).filter((x) => x.konu === k.kod).map((x) => ({ ...x, gun: k.kaynak }))),
    ]
    const kaynaklar = topla((x) => x.kaynaklar)
    const sorular = topla((x) => x.sorular)
    const kurs_sorulari = topla((x) => x.kurs_sorulari)
    const ek_dosyalar = [...new Set(gelen.map((k) => k.kaynak!))].map((gun) => {
      const no = new Set([1, ...[...kaynaklar, ...sorular, ...kurs_sorulari].filter((x) => x.gun === gun).map((x) => x.dosya)])
      return { gun, dosyalar: kaynakGun.get(gun)!.dosyalar.filter((d) => no.has(d.no)) }
    })
    return { ...ortak, ...(konular.length ? ders(konular.map((k) => k.kod)) : {}), konular, kaynaklar, sorular, kurs_sorulari, ek_dosyalar }
  })
  gunler.sort(sirala)

  // Bölünen konunun öbür yarısı hangi günde?
  const yer = new Map<string, Set<string>>()
  for (const g of gunler) if (g.tur === 'konu') for (const k of g.konular) yer.set(k.kod, (yer.get(k.kod) ?? new Set()).add(g.tarih))
  let hafta: Gun[] = []
  const son = gunler.map((g): Gun => {
    if (g.tur === 'konu') {
      hafta.push(g)
      const konular = g.konular.map((k) => (k.diger_gun ? { ...k, diger_gun: [...yer.get(k.kod)!].filter((t) => t !== g.tarih) } : k))
      return promptUyarla({ ...g, konular })
    }
    if (g.tur === 'haftasonu') {
      const kod = new Map(hafta.flatMap((x) => x.konular.map((k) => [k.kod, k])))
      hafta = []
      const ayni = kod.size === g.konular.length && g.konular.every((k) => kod.has(k.kod))
      if (ayni || !kod.size) return g
      return { ...g, ...ders([...kod.keys()]), konular: [...kod.values()].map((k) => ({ kod: k.kod, baslik: k.baslik, bolum: 'tekrar' as const, kaynak: g.id })) }
    }
    return g.tur === 'kamp' ? promptUyarla(g) : g
  })
  return { ...asil, gunler: son }
}

/** Aynı tarihe iki ders günü düşen tarihler. */
export function cakisanlar(i: Icerik): string[] {
  const t = i.gunler.filter((g) => g.tur === 'konu').map((g) => g.tarih)
  return t.filter((x, n) => t.indexOf(x) !== n)
}
/** Devamı ilk bölümünden önceye düşen konular. */
export function sirasiBozulan(i: Icerik): string[] {
  const ilk = new Map<string, string>()
  const devam = new Map<string, string>()
  for (const g of i.gunler) if (g.tur === 'konu') for (const k of g.konular) (k.bolum === 'ilk' ? ilk : k.bolum === 'devam' ? devam : undefined)?.set(k.kod, g.tarih)
  return [...devam].filter(([k, t]) => ilk.has(k) && t < ilk.get(k)!).map(([k]) => k)
}
/** Geri alınca iki ders aynı güne düşecekse önce sonraki değişiklik geri alınmalı. */
export function geriAlinirMi(asil: Icerik, hepsi: KayitliIslem[], anahtar: string): boolean {
  const once = cakisanlar(planUygula(asil, hepsi)).length
  return cakisanlar(planUygula(asil, hepsi.filter((i) => i.anahtar !== anahtar))).length <= once
}

export type Hedef = { tur: 'bos' } | { tur: 'dolu'; gun: Gun } | { tur: 'ekle'; gun: Gun } | { tur: 'olmaz'; neden: string }
/** Bir ders günü bu tarihe konabilir mi? */
export function hedefBak(i: Icerik, gun: Gun, tarih: string, bugun: string): Hedef {
  const kamp = i.gunler.find((g) => g.tur === 'kamp')?.tarih ?? '9999'
  if (tarih < bugun || tarih < i.program.baslangic) return { tur: 'olmaz', neden: 'Geçmiş bir tarih seçilemez.' }
  if (tarih >= kamp) return { tur: 'olmaz', neden: 'Kamp günlerine ders taşınamaz.' }
  const orada = gundekiler(i.gunler, tarih)
  const tatil = orada.find((g) => g.tur === 'tatil')
  if (tatil) return { tur: 'olmaz', neden: `Bu tarih tatil: ${tatil.etiket}.` }
  const ders = orada.find((g) => g.tur === 'konu' && g.id !== gun.id)
  if (!ders) return { tur: 'bos' }
  // Geçmişte kalan dersle yer değiştirmek öbür dersi geçmişe atardı; onun yerine eksik konular o güne eklenir.
  if (gun.tarih < bugun) return { tur: 'ekle', gun: ders }
  return { tur: 'dolu', gun: ders }
}
