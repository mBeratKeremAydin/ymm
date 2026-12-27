// Haftanın raporlarını toplar: zorlanılan yerler, yanlış ya da eksik sorular, tekrar maddeleri, eksik raporlar.
import { konuAnahtari, yapildi } from './adim'
import type { Gun, GunKonu, Icerik } from './icerik'
import type { Kayitlar } from './kayitTemel'
import { raporlar, type Rapor } from './rapor'
import { sadelestir, type Anlasildi, type Sonuc } from './raporCoz'
import { gunAy, kisaTarih } from './takvim'

/** Bir önceki tekrardan bu yana olan ders günleri; hafta sonuna taşınan ders de buna girer. */
export function haftaGunleri(i: Icerik, tekrar: Gun): Gun[] {
  const son = i.gunler.findIndex((g) => g.id === tekrar.id)
  let ilk = son
  while (ilk > 0 && i.gunler[ilk - 1]!.tur !== 'haftasonu') ilk--
  return i.gunler.slice(ilk, son).filter((g) => g.tur === 'konu' && g.konular.length > 0)
}

export interface Zorluk { kod: string; nokta: string; anlasildi: Anlasildi; gun: string }
export interface SoruSonucu { kod: string; soru: string; sonuc: Sonuc; gun: string }
export interface TekrarMaddesi { kod: string; madde: string; gun: string }

const ONCE: Record<Anlasildi, number> = { hayir: 0, kismen: 1, evet: 2 }
const SORU_ONCE: Record<Sonuc, number> = { yanlis: 0, eksik: 1, dogru: 2 }

/** Aynı şey iki raporda geçiyorsa sonuncusu kalır. Anlaşılmayan başa gelir. */
export function topla(liste: Rapor[]) {
  const sirali = [...liste].sort((a, b) => a.gun.localeCompare(b.gun) || a.an - b.an)
  const tek = <T extends { kod: string }>(hepsi: T[], yazi: (x: T) => string) => [...new Map(hepsi.map((x) => [`${x.kod}:${sadelestir(yazi(x))}`, x])).values()]
  const zor = tek(sirali.flatMap((r) => r.zor.map((x): Zorluk => ({ ...x, gun: r.gun }))), (x) => x.nokta).sort((a, b) => ONCE[a.anlasildi] - ONCE[b.anlasildi])
  const soru = tek(sirali.flatMap((r) => r.soru.map((x): SoruSonucu => ({ ...x, gun: r.gun }))), (x) => x.soru)
    .filter((x) => x.sonuc !== 'dogru')
    .sort((a, b) => SORU_ONCE[a.sonuc] - SORU_ONCE[b.sonuc])
  const zorda = new Set(zor.map((x) => `${x.kod}:${sadelestir(x.nokta)}`))
  // Raporlar zorlanılan yeri tekrar listesine de yazar; iki kez görünmesin.
  const tekrar = tek(sirali.flatMap((r) => r.tekrar.map((x): TekrarMaddesi => ({ ...x, gun: r.gun }))), (x) => x.madde).filter((x) => !zorda.has(`${x.kod}:${sadelestir(x.madde)}`))
  return { zor, soru, tekrar }
}

export function haftaTopla(i: Icerik, k: Kayitlar, tekrar: Gun, bugun: string) {
  const gunler = haftaGunleri(i, tekrar).map((gun) => ({ gun, raporlar: raporlar(k, gun.id) }))
  const hepsi = gunler.flatMap((g) => g.raporlar)
  // Bölünen konunun yalnız bir yarısı eksik olabilir; hangi yarı olduğu günüyle yazılır.
  const eksikKonu = gunler.flatMap(({ gun }) => (gun.tarih < bugun ? gun.konular.filter((x) => !yapildi(k, konuAnahtari(gun, x))).map((konu): { konu: GunKonu; gun: Gun } => ({ konu, gun })) : []))
  return { gunler, raporlar: hepsi, raporsuz: gunler.filter((g) => !g.raporlar.length && g.gun.tarih < bugun).map((g) => g.gun), eksikKonu, ...topla(hepsi) }
}
export type Hafta = ReturnType<typeof haftaTopla>

/** Bu konularda programın başından beri zorlanılan yerler. */
export function konuZorluklari(k: Kayitlar, kodlar: string[]) {
  const t = topla(raporlar(k))
  const benim = <T extends { kod: string }>(l: T[]) => l.filter((x) => kodlar.includes(x.kod))
  return { zor: benim(t.zor), soru: benim(t.soru) }
}

const ANLASILDI: Record<Anlasildi, string> = { hayir: 'anlaşılmadı', kismen: 'kısmen anlaşıldı', evet: 'sonunda anlaşıldı' }
const SONUC: Record<Sonuc, string> = { yanlis: 'yanlış', eksik: 'eksik', dogru: 'doğru' }

/** Kalıbın içine haftanın bilgilerini koyar. Karşılığı boş kalan paragraf metinden çıkar. */
export function haftaPromptu(kalip: string, tekrar: Gun, h: Hafta): string {
  const satir = (l: string[]) => l.map((x) => `- ${x}`).join('\n')
  const deger: Record<string, string> = {
    TARIH: kisaTarih(tekrar.tarih),
    DERSLER: tekrar.ders_adi ?? '',
    KONULAR: satir(tekrar.konular.map((x) => `${x.kod} ${x.baslik}`)),
    RAPORLAR: satir(h.raporlar.map((r) => raporAdi(r))),
    RAPORSUZ: satir(h.raporsuz.map((g) => `${kisaTarih(g.tarih)}: ${g.konular.map((x) => x.kod).join(', ')}`)),
    EKSIK: satir(h.eksikKonu.map(({ konu, gun }) => `${konu.kod} ${konu.baslik} (${gunAy(gun.tarih)})`)),
    ZOR: satir(h.zor.map((x) => `${x.kod}: ${x.nokta} (${ANLASILDI[x.anlasildi]})`)),
    SORU: satir(h.soru.map((x) => `${x.kod}: ${x.soru} (${SONUC[x.sonuc]})`)),
    TEKRAR: satir(h.tekrar.map((x) => `${x.kod}: ${x.madde}`)),
  }
  return kalip
    .split('\n\n')
    .filter((p) => [...p.matchAll(/\{([A-Z]+)\}/g)].every((m) => deger[m[1]!]))
    .map((p) => p.replace(/\{([A-Z]+)\}/g, (_, ad: string) => deger[ad]!))
    .join('\n\n')
}

export const raporAdi = (r: Rapor) => `${r.gun} Gün Sonu Raporu${r.sira ? ` ${r.sira}` : ''}.pdf`
