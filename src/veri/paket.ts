import { vt } from './baglanti'
import type { Gun, GunDosya } from './icerik'

const ALAN = 'ymm-paketler'
const adres = (gun: string, d: GunDosya) => `${location.origin}/ymm-paket/${gun}/${d.no}-${d.boyut}.pdf`

/** Dosyayı cihazdan, yoksa sunucudan getirir. İnen dosya saklanır, ikinci kez indirilmez. */
export async function dosyaGetir(gun: string, d: GunDosya): Promise<Blob> {
  const alan = await caches.open(ALAN).catch(() => null)
  const var_ = await alan?.match(adres(gun, d))
  if (var_) return var_.blob()
  const { data, error } = await vt.storage.from('paketler').download(`${gun}/${d.no}.pdf`)
  if (error) throw error
  // Yer kalmadıysa saklanamaz ama dosya yine açılır.
  await alan?.put(adres(gun, d), new Response(data, { headers: { 'content-type': 'application/pdf' } })).catch(() => undefined)
  return data
}

export const paketleriSil = () => caches.delete(ALAN).catch(() => false)

export const dosyaAdi = (gun: string, d: GunDosya) => `${gun} - ${d.no} ${d.ad}.pdf`

/** Günün kendi dosyaları ve başka günden alınan konuların dosyaları. */
export const paketler = (g: Gun) => [{ gun: g.id, dosyalar: g.dosyalar }, ...(g.ek_dosyalar ?? [])]

export async function gunuHazirla(g: Gun, ilerle: (n: number) => void): Promise<File[]> {
  const s: File[] = []
  for (const { gun, dosyalar } of paketler(g))
    for (const d of dosyalar) {
      s.push(new File([await dosyaGetir(gun, d)], dosyaAdi(gun, d), { type: 'application/pdf' }))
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
