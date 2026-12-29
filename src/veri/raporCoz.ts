// Gün sonu raporunun sonundaki kayıt satırlarını okur:
//   #RAPOR | 2026-12-28 | G      #KONU | G1 | çalışıldı      #ZOR | G1 | kısmen | nokta
//   #SORU | 2026/1 soru 2 | G1 | doğru      #TEKRAR | G1 | madde
export type KonuDurum = 'calisildi' | 'kismen' | 'calisilmadi'
export type Anlasildi = 'evet' | 'kismen' | 'hayir'
export type Sonuc = 'dogru' | 'eksik' | 'yanlis'
export interface RaporIcerigi {
  konu: { kod: string; durum: KonuDurum }[]
  zor: { kod: string; nokta: string; anlasildi: Anlasildi }[]
  soru: { soru: string; kod: string; sonuc: Sonuc }[]
  tekrar: { kod: string; madde: string }[]
}
export interface OkunanRapor extends RaporIcerigi {
  tarih?: string
  /** Kayıt satırı olduğu belli ama biçimi bozuk satırlar */
  okunamayan: string[]
}

export const bosRapor = (): RaporIcerigi => ({ konu: [], zor: [], soru: [], tekrar: [] })
export const bosMu = (r: RaporIcerigi) => r.konu.length + r.zor.length + r.soru.length + r.tekrar.length === 0

const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' }
/** Büyük-küçük harf, Türkçe harf ve boşluk farkını siler. */
export const sadelestir = (s: string) => s.normalize('NFKC').toLocaleLowerCase('tr').replace(/[ışğüöçâîû]/g, (h) => HARF[h]!).replace(/[^a-z0-9]/g, '')

const BAS = /^[\s•*\-–]*#?\s*(RAPOR|KONU|ZOR|SORU|TEKRAR)\s*[|｜¦]/
// Gemini satırları bazen alt alta değil, tek paragraf hâlinde yan yana yazar.
const ARADA = /(?=#\s*(?:RAPOR|KONU|ZOR|SORU|TEKRAR)\s*[|｜¦])/
const YARIM = /#\s*(?:RAPOR|KONU|ZOR|SORU|TEKRAR)$/
const SAYFA_NO = /^((sayfa|page)\s*)?\d+(\s*([/\-|]|of)\s*\d+)?$/i
/** Her sayfanın altında yinelenen rapor adı */
const ALT_YAZI = /^\d.{0,120}Gün Sonu Raporu$/i
// Türkçe harfi olmayan yazı tipinde ı, ş, ğ düşer ya da başka harfe döner; kalıplar o harfleri serbest bırakır.
const DURUM: [RegExp, KonuDurum][] = [[/^(bugun)?cal.{0,3}lmad.?$/, 'calisilmadi'], [/^k.?smen(cal.{0,3}ld.?)?$/, 'kismen'], [/^cal.{0,3}ld.?$/, 'calisildi']]
const ANLASILDI: [RegExp, Anlasildi][] = [[/^evet$/, 'evet'], [/^k.?smen$/, 'kismen'], [/^hay.?r$/, 'hayir']]
const SONUC: [RegExp, Sonuc][] = [[/^do.?ru$/, 'dogru'], [/^eksik$/, 'eksik'], [/^yanl.{0,2}$/, 'yanlis']]

/** Satırın sonuna sayfa başlığı gibi bir yazı bulaşmış olabilir; doldurulmamış kalıp ("evet / hayır") sayılmaz. */
function sec<T>(tablo: [RegExp, T][], ham = ''): T | undefined {
  const bul = (x: string) => tablo.find(([k]) => k.test(sadelestir(x)))?.[1]
  return bul(ham) ?? (ham.includes('/') ? undefined : bul(ham.trim().split(' ')[0]!))
}

function tarihBul(s: string): string | undefined {
  const a = /(\d{4})\s*-\s*(\d{2})\s*-\s*(\d{2})/.exec(s)
  if (a) return `${a[1]}-${a[2]}-${a[3]}`
  const b = /(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4})/.exec(s)
  return b ? `${b[3]}-${b[2]!.padStart(2, '0')}-${b[1]!.padStart(2, '0')}` : undefined
}

export function raporCoz(satirlar: string[], kodVar: (kod: string) => boolean, dosyaAdi = ''): OkunanRapor {
  const r: OkunanRapor = { ...bosRapor(), okunamayan: [] }
  // Uzun satır PDF'te alt satıra kırılır; sonraki kayıt satırına kadar olan metin ona aittir.
  const kayit: string[] = []
  let yarim = ''
  for (const ham of satirlar) {
    const satir = ham.normalize('NFKC').replace(/\\\|/g, '|').replace(/\s+/g, ' ').trim()
    if (!satir || SAYFA_NO.test(satir) || ALT_YAZI.test(satir)) continue
    let butun = `${yarim} ${satir}`.trim()
    // "#KONU" satır sonunda kalıp geri kalanı alta inmiş olabilir.
    yarim = YARIM.exec(butun)?.[0] ?? ''
    if (yarim) butun = butun.slice(0, -yarim.length)
    for (const s of butun.split(ARADA).map((x) => x.trim())) {
      if (!s) continue
      if (BAS.test(s)) kayit.push(s)
      else if (kayit.length) kayit[kayit.length - 1] += ` ${s}`
    }
  }
  const kodBul = (s = '') => {
    const kod = s.replace(/[[\]\s]/g, '').toLocaleUpperCase('en')
    return kodVar(kod) ? kod : undefined
  }
  const eklendi = new Set<string>()
  for (const s of kayit) {
    const tur = BAS.exec(s)![1]
    const p = s.split(/[|｜¦]/).slice(1).map((x) => x.trim())
    if (p.every((x) => !x || ['yok', '-', '–'].includes(x.toLocaleLowerCase('tr')))) continue
    if (tur === 'RAPOR') {
      r.tarih = tarihBul(p.join(' ')) ?? r.tarih
      continue
    }
    // Aynı satırın iki kez yazıldığı rapor çift sayılmasın.
    if (eklendi.has(sadelestir(s))) continue
    eklendi.add(sadelestir(s))
    if (tur === 'KONU') {
      const kod = kodBul(p[0])
      const durum = sec(DURUM, p[1])
      if (kod && durum) {
        r.konu = [...r.konu.filter((x) => x.kod !== kod), { kod, durum }]
        continue
      }
    } else if (tur === 'ZOR') {
      const kod = kodBul(p[0])
      const anlasildi = sec(ANLASILDI, p[1])
      const nokta = p.slice(2).join(' | ')
      if (kod && anlasildi && nokta) {
        r.zor.push({ kod, nokta, anlasildi })
        continue
      }
    } else if (tur === 'SORU') {
      const kod = kodBul(p[1])
      const sonuc = sec(SONUC, p[2])
      if (p[0] && kod && sonuc) {
        r.soru.push({ soru: p[0], kod, sonuc })
        continue
      }
    } else {
      const kod = kodBul(p[0])
      const madde = p.slice(1).join(' | ')
      if (kod && madde) {
        r.tekrar.push({ kod, madde })
        continue
      }
    }
    r.okunamayan.push(s)
  }
  r.tarih ??= tarihBul(dosyaAdi)
  return r
}
