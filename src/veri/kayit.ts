// İşaretler ve notlar. Değişiklik önce cihaza yazılır, sonra sunucuya gider; diğer cihazlara anında ulaşır.
import { useSyncExternalStore } from 'react'
import { vt } from './baglanti'
import { depoOku, depoOnek, depoSil, depoYaz } from './depo'

export type Deger = Record<string, unknown>
export interface Kayit { anahtar: string; deger: Deger; kullanici: string; zaman: string }
interface Bekleyen { deger: Deger; an: number }
export interface Kayitlar {
  satir: Record<string, Kayit>
  bekleyen: Record<string, Bekleyen>
  kisiler: Record<string, string>
}

const BOS: Kayitlar = { satir: {}, bekleyen: {}, kisiler: {} }
let hal = BOS
const dinleyen = new Set<() => void>()
const degis = (yeni: Partial<Kayitlar>) => {
  hal = { ...hal, ...yeni }
  dinleyen.forEach((f) => f())
}
export const useKayitlar = () =>
  useSyncExternalStore(
    (f) => {
      dinleyen.add(f)
      return () => dinleyen.delete(f)
    },
    () => hal,
  )

export const degerOku = (k: Kayitlar, anahtar: string): Deger | undefined => k.bekleyen[anahtar]?.deger ?? k.satir[anahtar]?.deger
export const bekleyenVar = () => Object.keys(hal.bekleyen).length > 0

/** Gelen satırlardan yalnız eldekinden yeni olanlar alınır. */
export function birlestir(eski: Record<string, Kayit>, gelen: Kayit[]): Record<string, Kayit> {
  const yeni = gelen.filter((g) => {
    const e = eski[g.anahtar]
    return !e || Date.parse(g.zaman) > Date.parse(e.zaman)
  })
  return yeni.length ? { ...eski, ...Object.fromEntries(yeni.map((y) => [y.anahtar, y])) } : eski
}

function al(gelen: Kayit[]) {
  const satir = birlestir(hal.satir, gelen)
  if (satir === hal.satir) return
  degis({ satir })
  void depoYaz('kayitlar', satir)
}

export function kayitYaz(anahtar: string, deger: Deger) {
  const b = { deger, an: Date.now() }
  degis({ bekleyen: { ...hal.bekleyen, [anahtar]: b } })
  void depoYaz(`bekleyen:${anahtar}`, b)
  void gonder()
}

function birak(anahtar: string, b: Bekleyen) {
  // Gönderilirken yeniden değiştiyse yeni hâli sırada kalır.
  if (hal.bekleyen[anahtar]?.an !== b.an) return
  const { [anahtar]: _, ...kalan } = hal.bekleyen
  degis({ bekleyen: kalan })
  void depoSil(`bekleyen:${anahtar}`)
}

let gonderiliyor: Promise<void> | undefined
export function gonder(): Promise<void> {
  return (gonderiliyor ??= sirayiBosalt().finally(() => (gonderiliyor = undefined)))
}
async function sirayiBosalt() {
  if (!bekleyenVar() || !(await vt.auth.getSession()).data.session) return
  for (;;) {
    const ilk = Object.entries(hal.bekleyen)[0]
    if (!ilk) return
    const [anahtar, b] = ilk
    const { data, error } = await vt.rpc('kayit_yaz', { anahtar, deger: b.deger, once_ms: Math.max(0, Date.now() - b.an) })
    // Veri hatası yeniden denemeyle düzelmez, sıradakileri de tıkamasın. Diğer hatalarda beklenir.
    if (error && !/^2[23]/.test(error.code)) return
    if (error) console.error('kayıt reddedildi', anahtar, error.code)
    else al([data as Kayit])
    birak(anahtar, b)
  }
}

const SAYFA = 1000
async function cek() {
  const { data: kisi } = await vt.from('uyeler').select('kullanici, ad')
  if (kisi?.length) {
    const kisiler = Object.fromEntries(kisi.map((k) => [k.kullanici as string, k.ad as string]))
    if (JSON.stringify(kisiler) !== JSON.stringify(hal.kisiler)) {
      degis({ kisiler })
      void depoYaz('kisiler', kisiler)
    }
  }
  for (let i = 0; ; i += SAYFA) {
    const { data, error } = await vt.from('kayit').select('anahtar, deger, kullanici, zaman').order('anahtar').range(i, i + SAYFA - 1)
    if (error) return
    al(data as Kayit[])
    if (data.length < SAYFA) return
  }
}

/** Giriş yapılınca çağrılır; dönen işlev dinlemeyi bırakır. */
export function kayitBaslat(): () => void {
  let bitti = false
  const esitle = () => {
    if (!bitti && document.visibilityState === 'visible') void gonder().then(cek)
  }
  void Promise.all([depoOku<Record<string, Kayit>>('kayitlar'), depoOku<Record<string, string>>('kisiler'), depoOnek<Bekleyen>('bekleyen:')]).then(([satir, kisiler, bekleyen]) => {
    if (bitti) return
    degis({ satir: birlestir(satir ?? {}, Object.values(hal.satir)), kisiler: kisiler ?? {}, bekleyen: { ...Object.fromEntries(bekleyen), ...hal.bekleyen } })
    esitle()
  })
  const kanal = vt
    .channel('kayit')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kayit' }, (o) => {
      if ('anahtar' in o.new) al([o.new as unknown as Kayit])
    })
    // Bağlantı koptuğu sırada olanlar yeniden bağlanınca alınır.
    .subscribe((d) => d === 'SUBSCRIBED' && esitle())
  const z = setInterval(esitle, 60_000)
  addEventListener('online', esitle)
  document.addEventListener('visibilitychange', esitle)
  return () => {
    bitti = true
    void vt.removeChannel(kanal)
    clearInterval(z)
    removeEventListener('online', esitle)
    document.removeEventListener('visibilitychange', esitle)
    degis(BOS)
  }
}
