import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { kayitAra, konuAra } from '../../src/veri/ara'
import type { Icerik, Konu } from '../../src/veri/icerik'
import type { Kayitlar } from '../../src/veri/kayit'
import { bul, govde, sade, sorguYaz, sozcukler } from '../../src/veri/sade'
import { soruSayimi, soruYerleri } from '../../src/veri/soru'

const konu = (kod: string, baslik: string, ozet: string) => ({ kod, ders: 'A', baslik, alt_konular: [], mevzuat: 'Madde 80', on_bilgi: { ozet, temel_kurallar: [], tutarlar_2026: [], yeni_kurallar: [], formuller: [], ornekler: [] } }) as unknown as Konu
const icerik = { program: { dersler: {} }, gunler: [], konular: { A1: konu('A1', 'Uydurma ışık', 'Kısa bir özet'), A2: konu('A2', 'Başka', 'İçinde IŞIK ve şemsiyeler geçer'), B1: konu('B1', 'Üçüncü', 'Işık burada da var') } } as unknown as Icerik
const kodlar = (q: string, d?: string) => konuAra(icerik, q, d).map((x) => x.kod)

describe('arama', () => {
  it('sade metin aynı uzunlukta; büyük-küçük ve Türkçe harf farkı yok', () => {
    for (const s of ['IĞDIR İĞNE şöçü', 'â î û ß ﬁ 😀 İ̇']) expect(sade(s)).toHaveLength(s.length)
    expect(sade('IŞIK İşçi')).toBe('isik isci')
    expect(sade('Mük.80/B')).toBe('muk 80 b')
  })
  it('sorgu: boş kelimeler atılır, sayı aynen, ek atma', () => {
    expect(sozcukler(' Mükerrer 80 ve ŞIK şık ')).toEqual(['mukerrer', '80', 'sik'])
    expect(sozcukler('ve')).toEqual(['ve'])
    expect(sozcukler("' | ! & ( )")).toEqual([])
    expect(sorguYaz(['mukerrer', '80'])).toBe('mukerrer:* & 80')
    expect([govde('istisnasi'), govde('kira'), govde('5510')]).toEqual(['istisn', 'kira', '5510'])
    expect([bul('madde 800', ['80']), bul('madde 80', ['80']), bul('yemsiye', ['sem'])]).toEqual([-1, 6, -1])
  })
  it('konular: başlıkta geçen önce, ders süzgeci, kod, ekli kelime', () => {
    expect(kodlar('isik')).toEqual(['A1', 'A2', 'B1'])
    expect(kodlar('IŞIK', 'B')).toEqual(['B1'])
    expect(kodlar('a2')).toEqual(['A2'])
    expect(kodlar('şemsiyesi')).toEqual(['A2'])
    expect(kodlar('uydurma ozet')).toEqual(['A1'])
    expect(kodlar('madde 8')).toEqual([])
    expect(konuAra(icerik, 'semsiye')[0]!.parca).toContain('şemsiyeler')
  })
  it('raporlar ve notlar, kaldırılan rapor çıkmaz', () => {
    const d = (deger: object) => ({ deger, an: 1 })
    const k = { satir: {}, kisiler: {}, bekleyen: { 'not:2026-12-28:x': d({ m: 'Işıklı not' }), 'rapor:2026-12-29:a': d({ zor: [{ kod: 'A1', nokta: 'ışık hızı' }], soru: [], tekrar: [] }), 'rapor:2026-12-30:b': d({ sil: true, zor: [{ kod: 'A1', nokta: 'ışık' }], soru: [], tekrar: [] }) } } as unknown as Kayitlar
    expect(kayitAra(k, 'isik').map((x) => [x.gun, x.tur])).toEqual([['2026-12-29', 'rapor'], ['2026-12-28', 'not']])
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek içerik: her sorunun yeri var, arama satırlarıyla kimlikler aynı', async () => {
    // @ts-expect-error düz JavaScript modülü
    const m = await import('../../araclar/icerik.mjs')
    const h = m.icerikHazirla()
    const bos = { sorular: [], kurs_sorulari: [] }
    const i = { gunler: h.gunler.map((g: { veri: { tarih: string } }) => ({ ...bos, ...g.veri, id: g.veri.tarih })), konular: Object.fromEntries(h.konular.map((k: { kod: string; veri: Konu }) => [k.kod, k.veri])) } as Icerik
    const y = soruYerleri(i)
    const kimlik = h.sorular.map((s: { id: string; veri: { tur?: string; konu: string; no: string } }) => (s.veri.tur === 'kurs' ? `K-${s.veri.konu}-${s.veri.no}` : s.id))
    expect([...y.keys()].sort()).toEqual([...kimlik].sort())
    for (const x of y.values()) {
      const d = i.gunler.find((g) => g.id === x.gun)!.dosyalar.find((z) => z.no === x.dosya)
      expect(d && x.sayfa >= 1 && x.sayfa <= d.sayfa, x.id).toBe(true)
      expect(`soru:${x.id}`).toMatch(/^soru:[^\p{Cc}]{1,60}$/u)
    }
    expect(Object.values(soruSayimi(i, { satir: {}, bekleyen: {}, kisiler: {} })).reduce((a, s) => a + s.toplam, 0)).toBe(1995)
    const t = performance.now()
    expect(konuAra(i, 'şüpheli alacak').length).toBeGreaterThan(0)
    expect(konuAra(i, 'SUPHELI ALACAK')).toEqual(konuAra(i, 'şüpheli alacak'))
    expect(performance.now() - t).toBeLessThan(1500)
  }, 60_000)
})
