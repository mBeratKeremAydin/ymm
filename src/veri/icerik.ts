import { vt } from './baglanti'
import { depoOku, depoYaz } from './depo'

export type DersKodu = string
export interface Ders { ad: string; kisa: string; renk: string }
export interface GunKonu { kod: string; baslik: string; bolum: 'tam' | 'ilk' | 'devam' | 'tekrar' | 'kamp'; net_saat?: number; diger_gun?: string[]; /** Konunun dosyalarının bulunduğu gün */ kaynak?: string }
export interface GunDosya { no: number; ad: string; sayfa: number; boyut: number }
export interface Bag { konu: string; dosya: number; sayfa: number; /** Başka günden gelen konunun dosya günü */ gun?: string }
export interface Kaynak extends Bag { tur: string; ad: string; kaynak: string; aralik: string }
export interface SoruBag extends Bag { id: string }
export interface KursSoruBag extends Bag { no: string }
export interface Gun {
  /** Asıl plandaki tarih; gün taşınsa da değişmez. */
  id: string
  tarih: string
  saat?: { bas: string; bit: string }
  atlandi?: boolean
  ek_dosyalar?: { gun: string; dosyalar: GunDosya[] }[]
  bitis?: string
  tur: 'konu' | 'haftasonu' | 'kamp' | 'tatil'
  gun: string
  etiket: string
  baslik?: string
  tur_no?: number
  bos_saat?: number
  ders: DersKodu[]
  ders_adi?: string
  konular: GunKonu[]
  dosyalar: GunDosya[]
  kaynaklar: Kaynak[]
  sorular: SoruBag[]
  kurs_sorulari: KursSoruBag[]
  gun_basi_promptu?: string
  gun_sonu_promptu?: string
}
export interface Konu {
  kod: string
  ders: DersKodu
  baslik: string
  alt_konular: string[]
  mevzuat: string
  on_bilgi: { ozet: string; temel_kurallar: string[]; tutarlar_2026: string[]; yeni_kurallar: string[]; formuller: string[]; ornekler: string[] }
  istatistik: { soru: number; soru_2022_sonrasi: number; sinavlar: string[] }
  gunler: string[]
}
export interface Icerik {
  surum: string
  program: { dersler: Record<DersKodu, Ders>; sinav: string; baslangic: string; bitis: string }
  gunler: Gun[]
  konular: Record<string, Konu>
}

type Satir = { veri: never }

async function indir(surum: string): Promise<Icerik> {
  const [g, k, p] = await Promise.all([
    vt.from('icerik_gun').select('veri').order('tarih'),
    vt.from('icerik_konu').select('veri').order('sira'),
    vt.from('icerik_genel').select('veri').eq('ad', 'program').single(),
  ])
  const hata = g.error ?? k.error ?? p.error
  if (hata) throw hata
  const gunler = (g.data as Satir[]).map((s): Gun => ({ ...bos, ...(s.veri as { tarih: string }), id: (s.veri as { tarih: string }).tarih }) as unknown as Gun)
  if (!gunler.length) throw new Error('içerik boş')
  return {
    surum,
    program: (p.data as Satir).veri,
    gunler,
    konular: Object.fromEntries((k.data as Satir[]).map((s) => [(s.veri as Konu).kod, s.veri as Konu])),
  }
}
const bos = { ders: [], konular: [], dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [] }

export const saklananIcerik = () => depoOku<Icerik>('icerik')

/** Sunucudaki içerik değiştiyse indirir, değişmediyse null döner. */
export async function icerikGuncelle(eski?: Icerik): Promise<Icerik | null> {
  const { data, error } = await vt.from('icerik_genel').select('veri').eq('ad', 'surum').single()
  if (error) throw error
  const { ozet } = (data as { veri: { ozet: string } }).veri
  if (eski?.surum === ozet) return null
  const yeni = await indir(ozet)
  await depoYaz('icerik', yeni)
  return yeni
}
