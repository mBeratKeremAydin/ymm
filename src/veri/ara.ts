// Genel arama. Konular, ön bilgiler, raporlar ve notlar cihazda; soru metinleri ve PDF sayfaları sunucuda aranır.
import { vt } from './baglanti'
import type { Icerik } from './icerik'
import { degerOku, type Kayitlar } from './kayit'
import { raporlar } from './rapor'
import { bul, govde, sade, sorguYaz, sozcukler } from './sade'

export interface KonuSonucu { kod: string; ders: string; baslik: string; parca: string }
export interface KayitSonucu { gun: string; tur: 'rapor' | 'not'; kisi?: string; parca: string }
export interface SunucuSonucu { id: string; ders: string; konular: string[]; yil: number | null; baslik: string; parca: string; hedef: { gun: string; no: number; sayfa: number } | null }

const BOY = 220
export const kes = (metin: string, yer: number) => {
  const bas = Math.max(0, yer - 60)
  return `${bas > 0 ? '…' : ''}${metin.slice(bas, bas + BOY).replace(/\s+/g, ' ').trim()}${metin.length > bas + BOY ? '…' : ''}`
}

/** Önce yazıldığı gibi, bulunmazsa eki atılmış hâliyle arar. */
function ikiKez<T>(q: string, ara: (s: string[]) => T[]): T[] {
  const s = sozcukler(q)
  if (!s.length) return []
  const ilk = ara(s)
  return ilk.length ? ilk : ara(s.map(govde))
}

const sakli = new WeakMap<Icerik, { kod: string; ders: string; baslik: string; sadeBaslik: string; metin: string; sadeMetin: string }[]>()
function konuBelgeleri(asil: Icerik) {
  let b = sakli.get(asil)
  if (!b) {
    b = Object.values(asil.konular).map((k) => {
      const o = k.on_bilgi
      const metin = [k.alt_konular.join(', '), k.mevzuat, o.ozet, ...o.temel_kurallar, ...o.yeni_kurallar, ...o.tutarlar_2026, ...o.formuller, ...o.ornekler].join('\n').normalize('NFKC')
      return { kod: k.kod, ders: k.ders, baslik: k.baslik, sadeBaslik: sade(`${k.kod} ${k.baslik}`), metin, sadeMetin: sade(metin) }
    })
    sakli.set(asil, b)
  }
  return b
}

export function konuAra(asil: Icerik, q: string, ders?: string): KonuSonucu[] {
  return ikiKez(q, (s) =>
    konuBelgeleri(asil)
      .filter((b) => !ders || b.kod[0] === ders)
      .flatMap((b) => {
        const baslikta = bul(b.sadeBaslik, s) >= 0
        // Kelimelerin bir kısmı başlıkta, bir kısmı metinde olabilir.
        if (!baslikta && bul(`${b.sadeBaslik} ${b.sadeMetin}`, s) < 0) return []
        const yer = Math.max(0, ...s.map((x) => bul(b.sadeMetin, [x])).filter((x) => x >= 0).slice(0, 1))
        return [{ sira: baslikta ? 0 : 1, kod: b.kod, ders: b.kod[0]!, baslik: b.baslik, parca: kes(b.metin, yer) }]
      })
      .sort((a, b) => a.sira - b.sira),
  )
}

export function kayitAra(k: Kayitlar, q: string): KayitSonucu[] {
  const belge: { gun: string; tur: 'rapor' | 'not'; kisi?: string; metin: string }[] = raporlar(k).flatMap((r) =>
    [...r.zor.map((x) => `${x.kod}: ${x.nokta}`), ...r.tekrar.map((x) => `${x.kod}: ${x.madde}`), ...r.soru.map((x) => `${x.kod}: ${x.soru}`)].map((metin) => ({ gun: r.gun, tur: 'rapor' as const, metin })),
  )
  for (const a of new Set([...Object.keys(k.satir), ...Object.keys(k.bekleyen)])) {
    if (!a.startsWith('not:')) continue
    const [, gun, kisi] = a.split(':')
    const metin = String(degerOku(k, a)?.m ?? '')
    if (metin) belge.push({ gun: gun!, tur: 'not', kisi, metin })
  }
  return ikiKez(q, (s) =>
    belge.flatMap(({ metin, ...b }) => {
      const m = metin.normalize('NFKC')
      const yer = bul(sade(m), s)
      return yer < 0 ? [] : [{ ...b, parca: kes(m, yer) }]
    }),
  )
}

export const SINIR = 30
export async function sunucuAra(q: string, tur: 'soru' | 'sayfa', o: { ders?: string; yil?: number; sinir?: number }): Promise<SunucuSonucu[]> {
  const dene = async (s: string[]) => {
    const { data, error } = await vt.rpc('ara', { sorgu: sorguYaz(s), ilk: s[0], tur_: tur, ders_: o.ders ?? null, yil_: o.yil ?? null, sinir: o.sinir ?? SINIR })
    if (error) throw error
    return data as SunucuSonucu[]
  }
  const s = sozcukler(q)
  if (!s.length) return []
  const ilk = await dene(s)
  const kisa = s.map(govde)
  return ilk.length || kisa.join() === s.join() ? ilk : dene(kisa)
}
