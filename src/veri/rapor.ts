import { adimlar, konuAnahtari, yapildi } from './adim'
import { vt } from './baglanti'
import type { Gun, Icerik } from './icerik'
import { degerOku, kayitYaz, type Kayitlar } from './kayit'
import { raporGetir, raporSakla } from './paket'
import { pdfSatirlari } from './pdf'
import { raporCoz, type OkunanRapor, type RaporIcerigi } from './raporCoz'

export interface Rapor extends RaporIcerigi {
  anahtar: string
  /** Yüklenen dosyanın kimliği, içeriğinden hesaplanır */
  id: string
  gun: string
  ad: string
  sayfa: number
  boyut: number
  an: number
  kim: string
  okunamayan: number
  elle?: boolean
  sil?: boolean
  /** Aynı günün ikinci ve sonraki raporlarında sıra */
  sira?: number
}

export function raporlar(k: Kayitlar, gun?: string): Rapor[] {
  const onek = gun ? `rapor:${gun}:` : 'rapor:'
  const ad = new Set([...Object.keys(k.satir), ...Object.keys(k.bekleyen)].filter((a) => a.startsWith(onek)))
  return [...ad]
    .map((anahtar) => {
      const [, g, id] = anahtar.split(':')
      return { ...(degerOku(k, anahtar) as unknown as Rapor), anahtar, gun: g!, id: id! }
    })
    .filter((r) => !r.sil)
    .sort((a, b) => a.an - b.an)
    .map((r, n, l) => {
      const once = l.slice(0, n).filter((x) => x.gun === r.gun).length
      return once ? { ...r, sira: once + 1 } : r
    })
}

export interface Hazir { dosya: File; id: string; sayfa: number; okunan: OkunanRapor }
export const EN_BUYUK = 20 * 1024 * 1024

export async function raporHazirla(secilen: File, icerik: Icerik): Promise<Hazir | { hata: string }> {
  if (secilen.size > EN_BUYUK) return { hata: 'Dosya 20 MB’tan büyük, yüklenemez.' }
  try {
    // Telefonda seçilen dosyaya erişim sonradan kesilebilir, içeriği hemen belleğe alınır.
    const dosya = new File([await secilen.arrayBuffer()], secilen.name, { type: 'application/pdf' })
    const { sayfa, satirlar } = await pdfSatirlari(dosya)
    const ozet = await crypto.subtle.digest('SHA-256', await dosya.arrayBuffer())
    const id = [...new Uint8Array(ozet).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
    return { dosya, id, sayfa, okunan: raporCoz(satirlar, (kod) => kod in icerik.konular, dosya.name) }
  } catch {
    return { hata: 'Bu dosya PDF olarak açılamadı. Gemini’den raporu yeniden indirip dene.' }
  }
}

/** Rapor bu güne mi ait? Ait değilse varsa doğru gün döner. */
export function gunUyar(h: Hazir, gun: Gun, icerik: Icerik): { uyar: true } | { uyar: false; tarih: string; dogru?: Gun } {
  const t = h.okunan.tarih
  // Taşınan günde eski tarihli prompt kullanılmış olabilir.
  if (!t || t === gun.tarih || t === gun.id) return { uyar: true }
  const aday = icerik.gunler.filter((g) => (g.tur === 'konu' || g.tur === 'kamp') && g.konular.length > 0)
  return { uyar: false, tarih: t, dogru: aday.find((g) => g.tarih === t) ?? aday.find((g) => g.id === t) }
}

/** Bir kayıt sunucuda en çok 20.000 karakter olabilir; sınırlar toplamı bunun altında tutar. */
export const SINIR = { konu: 40, zor: 20, soru: 50, tekrar: 15, yazi: 280, soruAdi: 40 }
export const kirp = (r: RaporIcerigi): RaporIcerigi => ({
  konu: r.konu.slice(0, SINIR.konu),
  zor: r.zor.slice(0, SINIR.zor).map((x) => ({ ...x, nokta: x.nokta.slice(0, SINIR.yazi) })),
  soru: r.soru.slice(0, SINIR.soru).map((x) => ({ ...x, soru: x.soru.slice(0, SINIR.soruAdi) })),
  tekrar: r.tekrar.slice(0, SINIR.tekrar).map((x) => ({ ...x, madde: x.madde.slice(0, SINIR.yazi) })),
})
const adet = (r: RaporIcerigi) => r.konu.length + r.zor.length + r.soru.length + r.tekrar.length

/** Raporda çalışıldı yazan konuları ve rapor adımını işaretler. İşaret kaldırmaz. */
function guneIsle(gun: Gun, r: RaporIcerigi, k: Kayitlar) {
  const bitti = new Set(r.konu.filter((x) => x.durum === 'calisildi').map((x) => x.kod))
  const anahtar = [...gun.konular.filter((x) => bitti.has(x.kod)).map((x) => konuAnahtari(gun, x)), ...adimlar(gun).filter((a) => a.anahtar.endsWith(':rapor')).map((a) => a.anahtar)]
  for (const a of anahtar) if (!yapildi(k, a)) kayitYaz(a, { t: true })
}

export async function raporYukle(h: Hazir, gun: Gun, kim: string, k: Kayitlar): Promise<boolean> {
  const { error } = await vt.storage.from('raporlar').upload(`${gun.id}/${h.id}.pdf`, h.dosya, { contentType: 'application/pdf' })
  // Aynı dosya daha önce yüklendiyse yeniden göndermek gerekmez.
  if (error && !/exists|duplicate/i.test(error.message)) return false
  await raporSakla(gun.id, h.id, h.dosya)
  const { okunamayan, tarih: _, ...icerik } = h.okunan
  // Elle düzeltilmiş bilgiler, aynı dosya yeniden yüklenince silinmesin.
  if (raporlar(k, gun.id).some((r) => r.id === h.id && r.elle)) return true
  const kisa = kirp(icerik)
  kayitYaz(`rapor:${gun.id}:${h.id}`, { ...kisa, ad: h.dosya.name.slice(0, 120), sayfa: h.sayfa, boyut: h.dosya.size, an: Date.now(), kim, okunamayan: okunamayan.length + adet(icerik) - adet(kisa) })
  guneIsle(gun, icerik, k)
  return true
}

const { stringify } = JSON
export function raporDuzelt({ anahtar, id: _, gun: __, sira: ___, ...eski }: Rapor, gun: Gun, icerik: RaporIcerigi, k: Kayitlar) {
  const yeni = { ...eski, ...kirp(icerik), okunamayan: 0, elle: true }
  if (stringify(yeni) !== stringify(eski)) kayitYaz(anahtar, yeni)
  guneIsle(gun, icerik, k)
}

export function raporKaldir({ anahtar, id: _, gun: __, sira: ___, ...eski }: Rapor, gun: Gun, k: Kayitlar) {
  kayitYaz(anahtar, { ...eski, sil: true })
  const adim = `adim:${gun.id}:rapor`
  if (raporlar(k, gun.id).length <= 1 && yapildi(k, adim)) kayitYaz(adim, { t: false })
}

export { raporGetir }
