// Hangi bildirimin kime, ne zaman gideceği. Sunucu işlevi de uygulamanın plan hesabını kullanır; bu yüzden burada tarayıcıya bağlı bir şey yoktur.
import { yapildi } from './adim'
import type { BildirimIcerik } from './bildirimIcerik'
import type { Gun, Icerik } from './icerik'
import { degerOku, type Kayitlar } from './kayitTemel'
import { genelSaat, islemler, planUygula, saatYazisi } from './plan'
import { acikTarihler, kalanYazisi } from './tarihler'
import { bugunTarih, kapsar, kisaTarih } from './takvim'

export type BildirimTuru = 'ders' | 'rapor' | 'tekrar' | 'haber' | 'tarih'
export const TURLER: Record<'calisan' | 'takipci', BildirimTuru[]> = { calisan: ['ders', 'rapor', 'tekrar', 'tarih'], takipci: ['haber', 'tarih'] }

export const bildirimAyari = (kullanici: string) => `ayar:bildirim:${kullanici}`
/** Kapatılmadıkça açıktır. */
export const turAcik = (k: Kayitlar, kullanici: string, tur: BildirimTuru) => degerOku(k, bildirimAyari(kullanici))?.[tur] !== false

export const tekrarAnahtari = (g: Gun) => `tekrar:${g.id}`
export const tekrarCevabi = (k: Kayitlar, g: Gun) => degerOku(k, tekrarAnahtari(g))?.c as 'evet' | 'hayir' | undefined

const YARIM = 30
const UC_SAAT = 180
export const dakika = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
const saat = (d: number) => `${String(Math.floor(d / 60)).padStart(2, '0')}.${String(d % 60).padStart(2, '0')}`
/** Hatırlatma saatleri: dersten yarım saat önce, bittikten yarım saat sonra. Gece yarısını aşmaz. */
export const hatirlatmaDakikalari = (s: { bas: string; bit: string }) => ({ ders: Math.max(0, dakika(s.bas) - YARIM), rapor: Math.min(23 * 60 + 30, dakika(s.bit) + YARIM) })
export function hatirlatmaSaatleri(s: { bas: string; bit: string }) {
  const d = hatirlatmaDakikalari(s)
  return { ders: saat(d.ders), rapor: saat(d.rapor) }
}

export interface Kisi { kullanici: string; ad: string; rol: 'calisan' | 'takipci' }
export interface Hatirlatma {
  /** Aynı kişiye aynı anahtar bir kez gider. */
  anahtar: string
  kullanici: string
  /** Kaç saniye sonra anlamını yitirir */
  omur: number
  icerik: BildirimIcerik
}

const trSaat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
/** Önemli tarihler dersten önce, sabah 9'da; telefon kapalıysa akşama kadar beklenir. */
const TARIH_BAS = 9 * 60
const TARIH_BIT = 21 * 60
const HABER_OMRU = 86_400_000

export function gonderilecekler(asil: Icerik, k: Kayitlar, kisiler: Kisi[], simdi: Date): Hatirlatma[] {
  const icerik = planUygula(asil, islemler(k), genelSaat(k))
  const bugun = bugunTarih(simdi)
  const an = dakika(trSaat.format(simdi))
  const cikan: Hatirlatma[] = []
  const ekle = (rol: Kisi['rol'], tur: BildirimTuru, id: string, son: number, icerik: Omit<BildirimIcerik, 'etiket'>, haric?: string) => {
    for (const p of kisiler)
      if (p.rol === rol && p.kullanici !== haric && turAcik(k, p.kullanici, tur))
        cikan.push({ anahtar: `${tur}:${id}`, kullanici: p.kullanici, omur: Math.max(60, son), icerik: { ...icerik, etiket: `${tur}:${id}` } })
  }
  const kisa = (g: Gun) => g.ders.map((d) => icerik.program.dersler[d]?.kisa ?? d).join(', ')
  const raporlar = Object.entries(k.satir).filter(([a, s]) => a.startsWith('rapor:') && s.deger.sil !== true)

  for (const g of icerik.gunler) {
    if (!kapsar(g, bugun) || g.tur === 'tatil' || g.atlandi || !g.konular.length) continue
    const d = hatirlatmaDakikalari(g.saat!)
    const adres = `#/gun/${g.id}`
    // Tarih anahtarda durur: bugün hatırlatılan ders yarına taşınırsa yarın yeniden hatırlatılır.
    const id = `${bugun}:${g.id}`
    if (g.tur === 'haftasonu') {
      if (g.tarih === bugun && an >= d.ders && an < d.ders + UC_SAAT && !tekrarCevabi(k, g) && !yapildi(k, `adim:${g.id}:tekrar`))
        ekle('calisan', 'tekrar', id, (d.ders + UC_SAAT - an) * 60, { baslik: 'Bu hafta genel tekrar yapılacak mı?', metin: `İsteğe bağlı. Haftanın dersleri: ${kisa(g)}.`, adres })
      continue
    }
    const bas = dakika(g.saat!.bas)
    if (an >= d.ders && an < bas)
      ekle('calisan', 'ders', id, (bas - an) * 60, { baslik: `Bugünkü ders: ${kisa(g)}`, metin: `${saatYazisi(g.saat!)}. ${g.tur === 'kamp' ? `Kamp, ${g.tur_no}. tur` : g.konular.map((x) => `${x.kod} ${x.baslik}`).join(', ')}`, adres })
    if (an >= d.rapor && an < d.rapor + UC_SAAT && !yapildi(k, `adim:${g.id}:rapor`) && !raporlar.some(([a]) => a.startsWith(`rapor:${g.id}:`)))
      ekle('calisan', 'rapor', id, (d.rapor + UC_SAAT - an) * 60, { baslik: 'Gün sonu raporunu yükle', metin: `${kisa(g)}. Raporu Gemini’den al, bu güne yükle.`, adres })
  }

  if (an >= TARIH_BAS && an < TARIH_BIT)
    for (const rol of ['calisan', 'takipci'] as const)
      for (const t of acikTarihler(k, rol, bugun))
        if (t.bildir.includes(bugun)) ekle(rol, 'tarih', `${t.id}:${bugun}`, (TARIH_BIT - an) * 60, { baslik: t.ad, metin: `${kalanYazisi(t, bugun)} ${t.aciklama}`.trim(), adres: '#/' })

  for (const [a, s] of raporlar) {
    const yas = simdi.getTime() - Date.parse(s.zaman)
    if (yas > HABER_OMRU) continue
    const id = a.split(':')[1]!
    const g = icerik.gunler.find((x) => x.id === id)
    ekle('takipci', 'haber', a.slice(6), 86_400, { baslik: 'Gün sonu raporu yüklendi', metin: `${kisaTarih(g?.tarih ?? id)}${g ? `, ${kisa(g)}` : ''}`, adres: `#/gun/${id}` }, String(s.deger.kim ?? s.kullanici))
  }
  return cikan
}

/** Sunucuyla bağ; testte yerine başkası konur. */
export interface Bag {
  /** Bildirim alabilecek cihazı olan kişiler */
  cihazli(): Promise<Set<string>>
  oku(): Promise<{ asil: Icerik; kayitlar: Kayitlar; kisiler: Kisi[] }>
  /** Deftere yazar; daha önce yazılmışsa false döner. */
  ayir(anahtar: string, kullanici: string): Promise<boolean>
  birak(anahtar: string, kullanici: string): Promise<void>
  /** En az bir cihaza ulaştıysa true */
  gonder(kullanici: string, icerik: BildirimIcerik, omur: number): Promise<boolean>
}

export async function tur(bag: Bag, simdi: Date): Promise<number> {
  const cihazli = await bag.cihazli()
  if (!cihazli.size) return 0
  const { asil, kayitlar, kisiler } = await bag.oku()
  const giden = await Promise.all(
    gonderilecekler(asil, kayitlar, kisiler.filter((p) => cihazli.has(p.kullanici)), simdi).map(async (h) => {
      if (!(await bag.ayir(h.anahtar, h.kullanici))) return false
      const oldu = await bag.gonder(h.kullanici, h.icerik, h.omur).catch(() => false)
      // Hiçbir cihaza ulaşmadıysa sonraki turda yeniden denenir.
      if (!oldu) await bag.birak(h.anahtar, h.kullanici)
      return oldu
    }),
  )
  return giden.filter(Boolean).length
}
