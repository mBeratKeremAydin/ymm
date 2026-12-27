import { vt } from './baglanti'
import type { Gun, GunDosya } from './icerik'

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
export const paketler = (g: Gun) => [{ gun: g.id, dosyalar: g.dosyalar }, ...(g.ek_dosyalar ?? [])]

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
  for (const d of dosyalar) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(d)
    a.download = d.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    await new Promise((r) => setTimeout(r, 400))
  }
}
