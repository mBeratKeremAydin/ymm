// Aramada büyük-küçük harf ve Türkçe harf farkını siler. araclar/arama.mjs de bunu kullanır, bu yüzden başka dosyaya bağlı değildir.
const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' }

// Her harf bir kez hesaplanır; dil kuralıyla küçültmek pahalıdır.
const HAZIR = new Map<string, string>()

/** Uzunluğu değiştirmez: sade metindeki yer, asıl metindeki yerle aynıdır. */
export function sade(s: string): string {
  let y = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    let h = HAZIR.get(c)
    if (h === undefined) {
      const k = c.toLocaleLowerCase('tr')[0]!
      h = HARF[k] ?? k
      HAZIR.set(c, (h = /[a-z0-9]/.test(h) ? h : ' '))
    }
    y += h
  }
  return y
}

const BOS = new Set(['ve', 'ile', 'veya', 'ya', 'da', 'de', 'icin', 'bir', 'bu'])
export function sozcukler(sorgu: string): string[] {
  const hepsi = [...new Set(sade(sorgu.normalize('NFKC')).split(' ').filter(Boolean))]
  const dolu = hepsi.filter((s) => !BOS.has(s) && (s.length > 1 || /\d/.test(s)))
  return (dolu.length ? dolu : hepsi).slice(0, 8)
}
/** Ekleri atar: "istisnası" ile "istisnalar" birbirini bulur. */
export const govde = (s: string) => (/\d/.test(s) || s.length < 6 ? s : s.slice(0, Math.max(5, s.length - 3)))

const tam = (s: string) => /^\d+$/.test(s)
/** Sunucunun arama dili: sayı aynen, kelime başından eşleşir. */
export const sorguYaz = (s: string[]) => s.map((x) => (tam(x) ? x : `${x}:*`)).join(' & ')

/** Kelimelerin hepsi geçiyorsa ilk geçtiği yer, yoksa -1. */
export function bul(sadeMetin: string, s: string[]): number {
  const m = ` ${sadeMetin} `
  let ilk = -1
  for (const x of s) {
    const y = m.indexOf(tam(x) ? ` ${x} ` : ` ${x}`)
    if (y < 0) return -1
    if (ilk < 0) ilk = y
  }
  return ilk
}
