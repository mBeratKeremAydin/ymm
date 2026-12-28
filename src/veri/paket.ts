import { vt } from './baglanti'
import type { Gun, GunDosya, Icerik } from './icerik'
import { gunEkle, gunFarki } from './takvim'

const ALAN = 'ymm-paketler'
const adres = (gun: string, d: GunDosya) => `${location.origin}/ymm-paket/${gun}/${d.no}-${d.boyut}.pdf`

const pdfYaniti = (b: Blob) => new Response(b, { headers: { 'content-type': 'application/pdf' } })

/** Dosyayı cihazdan, yoksa sunucudan getirir. İnen dosya saklanır, ikinci kez indirilmez. */
async function getir(alanAdi: string, yol: string, saklama: string): Promise<Blob> {
  const alan = await caches.open(ALAN).catch(() => null)
  const var_ = await alan?.match(saklama)
  if (var_) return var_.blob()
  const { data, error } = await vt.storage.from(alanAdi).download(yol)
  if (error) throw error
  // Yer kalmadıysa saklanamaz ama dosya yine açılır.
  await alan?.put(saklama, pdfYaniti(data)).catch(() => undefined)
  return data
}
export const dosyaGetir = (gun: string, d: GunDosya) => getir('paketler', `${gun}/${d.no}.pdf`, adres(gun, d))

const raporAdresi = (gun: string, id: string) => `${location.origin}/ymm-rapor/${gun}/${id}.pdf`
export const raporGetir = (gun: string, id: string) => getir('raporlar', `${gun}/${id}.pdf`, raporAdresi(gun, id))
/** Yeni yüklenen rapor yeniden indirilmesin. */
export const raporSakla = (gun: string, id: string, b: Blob) => caches.open(ALAN).then((a) => a.put(raporAdresi(gun, id), pdfYaniti(b))).catch(() => undefined)

export const paketleriSil = () => caches.delete(ALAN).catch(() => false)

export const dosyaAdi = (gun: string, d: GunDosya) => `${gun} - ${d.no} ${d.ad}.pdf`

/** Günün kendi dosyaları ve başka günden alınan konuların dosyaları. */
/** Ders sırasında baştan sona işlenmeyen, gerekince bakılan dosyalar: kanun, eski sorular, kurs soruları, ek okuma. Promptlar da bu ayrımı kullanır. */
const ARKADA = [3, 5, 6, 7]
export function dosyaGruplari(g: Gun, dosyalar: GunDosya[]) {
  const arkada = g.tur === 'konu' ? dosyalar.filter((d) => ARKADA.includes(d.no)) : []
  if (!arkada.length) return [{ ad: '', dosyalar }]
  return [{ ad: 'Bugün çalışılacak', dosyalar: dosyalar.filter((d) => !arkada.includes(d)) }, { ad: 'Gerekince bakılacak', dosyalar: arkada }]
}

export const paketler = (g: Gun) => [{ gun: g.id, dosyalar: g.dosyalar }, ...(g.ek_dosyalar ?? [])]

export { adres as paketAdresi }
export interface HaftaPaketi { pazartesi: string; dosyalar: { gun: string; d: GunDosya }[] }

/** Dosyası olan haftalar. Taşınan konunun dosyası, taşındığı haftaya girer. */
export function haftalar(i: Icerik): HaftaPaketi[] {
  const m = new Map<string, Map<string, { gun: string; d: GunDosya }>>()
  for (const g of i.gunler) {
    // 29 Aralık 2025 pazartesidir.
    const pazartesi = gunEkle(g.tarih, -(((gunFarki('2025-12-29', g.tarih) % 7) + 7) % 7))
    for (const p of paketler(g))
      for (const d of p.dosyalar) {
        if (!m.has(pazartesi)) m.set(pazartesi, new Map())
        m.get(pazartesi)!.set(adres(p.gun, d), { gun: p.gun, d })
      }
  }
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([pazartesi, d]) => ({ pazartesi, dosyalar: [...d.values()] }))
}

/** Cihazda duran ders dosyaları: adresi ve boyutu. */
export async function inenler(): Promise<Map<string, number>> {
  const alan = await caches.open(ALAN).catch(() => null)
  const adresler = ((await alan?.keys()) ?? []).map((r) => r.url).filter((u) => u.includes('/ymm-paket/'))
  return new Map(adresler.map((u) => [u, Number(/-(\d+)\.pdf$/.exec(u)?.[1] ?? 0)]))
}
/** Raporlar kalır, yalnız ders dosyaları silinir. */
export async function inenleriSil() {
  const alan = await caches.open(ALAN)
  await Promise.all([...(await inenler()).keys()].map((u) => alan.delete(u)))
}

export async function dosyalariIndir(liste: HaftaPaketi['dosyalar'], ilerle: (n: number) => void) {
  // Cihaz yer açmak isterse bu dosyaları kendiliğinden silmesin.
  await navigator.storage?.persist?.().catch(() => false)
  const alan = await caches.open(ALAN)
  const sira = [...liste]
  let n = 0
  // Biri olmazsa sıra boşalır, süren diğer indirmeler de beklenir.
  const sonuc = await Promise.allSettled(
    Array.from({ length: 3 }, async () => {
      for (let x; (x = sira.shift()); ) {
        try {
          const { data, error } = await vt.storage.from('paketler').download(`${x.gun}/${x.d.no}.pdf`)
          if (error) throw error
          await alan.put(adres(x.gun, x.d), pdfYaniti(data))
        } catch (e) {
          sira.length = 0
          throw e
        }
        ilerle(++n)
      }
    }),
  )
  const olmayan = sonuc.find((s) => s.status === 'rejected')
  if (olmayan) throw olmayan.reason
}

export interface EkRapor { gun: string; id: string; ad: string }

export async function gunuHazirla(g: Gun, raporlar: EkRapor[], ilerle: (n: number) => void): Promise<File[]> {
  const s: File[] = []
  for (const { gun, dosyalar } of paketler(g))
    for (const d of dosyalar) {
      s.push(new File([await dosyaGetir(gun, d)], dosyaAdi(gun, d), { type: 'application/pdf' }))
      ilerle(s.length)
    }
  for (const r of raporlar) {
    s.push(new File([await raporGetir(r.gun, r.id)], r.ad, { type: 'application/pdf' }))
    ilerle(s.length)
  }
  return s
}

const dokunmatik = () => matchMedia('(pointer: coarse)').matches
export const paylasilir = (d: File[]) => dokunmatik() && Boolean(navigator.canShare?.({ files: d }))

/** Telefonda paylaşım penceresini açar, bilgisayarda indirilenler klasörüne kaydeder. */
export async function dosyalariVer(dosyalar: File[]) {
  if (paylasilir(dosyalar)) {
    await navigator.share({ files: dosyalar }).catch((e: DOMException) => {
      if (e.name !== 'AbortError') throw e
    })
    return
  }
  await dosyalariKaydet(dosyalar)
}

/** İndirilenler klasörüne kaydeder. iPhone'da bunu paylaşım penceresindeki "Dosyalar'a Kaydet" yapar. */
export async function dosyalariKaydet(dosyalar: File[]) {
  for (const d of dosyalar) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(d)
    a.download = d.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    await new Promise((r) => setTimeout(r, 400))
  }
}
