import { describe, expect, it } from 'vitest'
// @ts-expect-error düz JavaScript modülü
import * as d from '../../araclar/denetim-kurallari.mjs'

describe('denetim', () => {
  it('içerik dosyalarını reddeder', () => {
    for (const ad of ['public/ders.pdf', 'src/gunler.json', 'a.zip', 'b.docx', 'public/sayfa.png', 'not.txt']) expect(d.dosyaSorunu(ad, 10), ad).toBeTruthy()
    for (const ad of ['src/main.tsx', 'package.json', 'public/ikon-192.png', '.gitignore']) expect(d.dosyaSorunu(ad, 10), ad).toBeNull()
    expect(d.dosyaSorunu('src/veri.ts', 900_000)).toBeTruthy()
  })
  it('gizli anahtarları yakalar', () => {
    const jwt = (rol: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role: rol, iss: 'deneme' })).toString('base64url')}.abcdefghijklmnop`
    expect(d.metinSorunlari('sb_secret_' + 'a'.repeat(20))).toHaveLength(1)
    expect(d.metinSorunlari(jwt('service_role'))).toHaveLength(1)
    expect(d.metinSorunlari('biri' + '@' + 'gmail.com')).toHaveLength(1)
    expect(d.metinSorunlari(jwt('anon') + ' sb_publishable_abcdefghijkl')).toHaveLength(0)
  })
  it('ders metnini büyük küçük harf ve noktalama farkına rağmen bulur', () => {
    const kume = d.parcaKumesi(['Bir iki üç dört beş altı yedi sekiz dokuz.', '1 2 3 4 5 6 7 8'])
    expect(d.parcaBul(d.kelimeler('const x = "İKİ ÜÇ, dört beş; altı yedi SEKİZ"'), kume)).toBeTruthy()
    expect(d.parcaBul(d.kelimeler('iki üç dört beş altı yedi'), kume)).toBeNull()
    expect(d.parcaBul(d.kelimeler('1 2 3 4 5 6 7 8'), kume)).toBeNull()
  })
  it('yasak adı yalnız tam kelime olarak arar', () => {
    expect(d.yasakBul(d.kelimeler('Kale Kursu notu'), ['kale'])).toBe(true)
    expect(d.yasakBul(d.kelimeler('kaleci'), ['kale'])).toBe(false)
  })
})
