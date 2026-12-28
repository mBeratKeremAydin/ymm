import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Gun, Icerik } from '../../src/veri/icerik'
import { cakisanlar, geriAlinirMi, hedefBak, planUygula, sirasiBozulan, type Islem, type KayitliIslem } from '../../src/veri/plan'
import { durumBul } from '../../src/veri/takvim'

const konu = (kod: string, bolum = 'tam', net_saat = 3, diger_gun?: string[]) => ({ kod, baslik: `${kod} adı`, bolum, net_saat, ...(diger_gun && { diger_gun }) })
const gun = (tarih: string, konular: object[], ek: object = {}) =>
  ({
    id: tarih, tarih, tur: 'konu', gun: '', etiket: '', ders: ['A'], ders_adi: 'Birinci', konular, kurs_sorulari: [],
    dosyalar: [{ no: 1, ad: 'Ön Bilgi' }, { no: 2, ad: 'Notlar' }, { no: 4, ad: 'Sorular' }],
    kaynaklar: konular.map((k) => ({ konu: (k as { kod: string }).kod, ad: 'x', dosya: 2, sayfa: 1 })),
    sorular: konular.map((k) => ({ id: 'A2026-1#1', konu: (k as { kod: string }).kod, dosya: 4, sayfa: 1 })),
    gun_basi_promptu: 'TARİH: eski\nDERS: eski\nSAAT: eski\nKONULAR\n- eski\n- eski\n\nEKLEDİĞİM DOSYALAR\n1. Ön Bilgi\n\nÖNCE BAŞLIKLARI ÇIKAR\n- x\n\nKURALLAR\n- x',
    gun_sonu_promptu: `TARİH: eski\nDERS: eski\nKONULAR: eski\nDOSYA ADI: ${tarih} Rapor.pdf\n#RAPOR | ${tarih} | A`,
    ...ek,
  }) as unknown as Gun
const asil = {
  program: { baslangic: '2026-12-28', bitis: '2027-01-12', dersler: { A: { ad: 'Birinci' }, B: { ad: 'İkinci' } } },
  konular: {},
  gunler: [
    gun('2026-12-28', [konu('A1'), konu('A2', 'ilk', 1, ['2026-12-29'])]),
    gun('2026-12-29', [konu('A2', 'devam', 1.5, ['2026-12-28']), konu('A3')]),
    { id: '2027-01-01', tarih: '2027-01-01', tur: 'tatil', etiket: 'Yılbaşı', konular: [] },
    gun('2027-01-02', [konu('A1'), konu('A2'), konu('A3')], { tur: 'haftasonu', bitis: '2027-01-03', gun_sonu_promptu: undefined }),
    gun('2027-01-04', [konu('B1')], { ders: ['B'], ders_adi: 'İkinci' }),
    gun('2027-01-09', [konu('B1')], { tur: 'haftasonu', bitis: '2027-01-10', gun_sonu_promptu: undefined }),
    gun('2027-01-11', [konu('A1')], { tur: 'kamp' }),
  ],
} as unknown as Icerik
const is = (i: Partial<Islem>, an = 1): KayitliIslem => ({ an, kim: 'x', yazi: '', anahtar: `plan:${an}`, ...i })
const bul = (i: Icerik, id: string) => i.gunler.find((g) => g.id === id)!

describe('plan', () => {
  it('yer değiştirme: tarih, sıra, tekrar konuları, metinler; asıl plan bozulmaz', () => {
    const once = JSON.stringify(asil)
    const p = planUygula(asil, [is({ gun: { '2026-12-28': '2027-01-04', '2027-01-04': '2026-12-28' } })])
    expect(JSON.stringify(asil)).toBe(once)
    expect(p.gunler.filter((g) => g.tur === 'konu').map((g) => g.id)).toEqual(['2027-01-04', '2026-12-29', '2026-12-28'])
    expect(bul(p, '2027-01-02')).toMatchObject({ ders: ['B', 'A'], konular: [{ kod: 'B1' }, { kod: 'A2' }, { kod: 'A3' }] })
    expect(bul(p, '2027-01-09').konular.map((k) => k.kod)).toEqual(['A1', 'A2'])
    expect(sirasiBozulan(p)).toEqual(['A2'])
    const g = bul(p, '2026-12-28')
    expect(g.gun_basi_promptu).toContain('TARİH: 04.01.2027 Pazartesi\nDERS: Birinci\nSAAT: 10.00-16.00, net çalışma 4 saat\nKONULAR\n- A1 A1 adı (3 saat, konunun tamamı)\n- A2 A2 adı (1 saat, ilk bölüm; devamı 29 Aralık)\n\n')
    expect(g.gun_sonu_promptu).toBe('TARİH: 04.01.2027 Pazartesi\nDERS: Birinci\nKONULAR: A1 A1 adı; A2 A2 adı\nDOSYA ADI: 2027-01-04 Rapor.pdf\n#RAPOR | 2027-01-04 | A')
  })
  it('konu başka güne gidince kaynağı ve dosyaları birlikte gider', () => {
    const p = planUygula(asil, [is({ konu: { '2026-12-28:A1': { g: '2027-01-04', s: 2 } }, saat: { '2027-01-04': { bas: '11:00', bit: '17:00' } } })])
    expect(bul(p, '2026-12-28')).toMatchObject({ konular: [{ kod: 'A2' }], kaynaklar: [{ konu: 'A2' }], sorular: [{ konu: 'A2' }] })
    const g = bul(p, '2027-01-04')
    expect(g).toMatchObject({ ders: ['B', 'A'], konular: [{ kod: 'B1' }, { kod: 'A1', kaynak: '2026-12-28', net_saat: 2 }], ek_dosyalar: [{ gun: '2026-12-28', dosyalar: [{ no: 1 }, { no: 2 }, { no: 4 }] }] })
    expect(g.sorular[1]).toMatchObject({ konu: 'A1', gun: '2026-12-28' })
    expect(g.gun_basi_promptu).toContain('SAAT: 11.00-17.00, net çalışma 5 saat')
    expect(g.gun_basi_promptu).toContain('A1 için başka günün paketinden: Ön Bilgi, Notlar, Sorular (adı 2026-12-28 ile başlayan dosyalar, yukarıdaki sırayla kullan)\n\nÖNCE BAŞLIKLARI ÇIKAR')
  })
  it('geri alınan işlem sayılmaz, çakışma yaratan geri alma engellenir', () => {
    const a = is({ gun: { '2026-12-28': '2027-01-03' } }, 1)
    const b = is({ gun: { '2027-01-04': '2026-12-28' } }, 2)
    expect(cakisanlar(planUygula(asil, [{ ...a, geri: 'x' }, b]))).toEqual(['2026-12-28'])
    expect(geriAlinirMi(asil, [a, b], a.anahtar)).toBe(false)
    expect(geriAlinirMi(asil, [a, b], b.anahtar)).toBe(true)
    expect(bul(planUygula(asil, [{ ...a, geri: 'x' }]), '2026-12-28').tarih).toBe('2026-12-28')
  })
  it('hedef kuralları', () => {
    const p = planUygula(asil, [])
    const g = bul(p, '2026-12-28')
    const bak = (t: string, bugun = '2026-12-28', x = g) => hedefBak(p, x, t, bugun)
    expect(bak('2027-01-03')).toEqual({ tur: 'bos' })
    expect(bak('2027-01-04')).toMatchObject({ tur: 'dolu', gun: { id: '2027-01-04' } })
    expect(bak('2027-01-01')).toMatchObject({ tur: 'olmaz', neden: 'Bu tarih tatil: Yılbaşı.' })
    expect(bak('2027-01-11').tur).toBe('olmaz')
    expect(bak('2026-12-27').tur).toBe('olmaz')
    expect(bak('2027-01-04', '2026-12-30')).toMatchObject({ tur: 'ekle', gun: { id: '2027-01-04' } })
    expect(bak('2027-01-03', '2026-12-30').tur).toBe('bos')
  })
  it('hafta sonuna taşınan ders o gün önde, tekrar yanında', () => {
    const d = durumBul(planUygula(asil, [is({ gun: { '2026-12-28': '2027-01-02' } })]), '2027-01-02')
    expect([d.bugun?.id, d.ayrica.map((g) => g.id)]).toEqual(['2026-12-28', ['2027-01-02']])
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek program: düzenleme yokken hiçbir şey değişmez', async () => {
    // @ts-expect-error düz JavaScript modülü
    const h = (await import('../../araclar/icerik.mjs')).icerikHazirla()
    const bos = { ders: [], konular: [], dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [] }
    const gercek = { program: h.genel.find((g: { ad: string }) => g.ad === 'program').veri, konular: {}, gunler: h.gunler.map((g: { veri: Gun }) => ({ ...bos, ...g.veri, id: g.veri.tarih })) } as Icerik
    const p = planUygula(gercek, [])
    expect(p.gunler).toHaveLength(85)
    const sade = (g: Gun) => JSON.parse(JSON.stringify({ ...g, saat: undefined, konular: g.konular.map((k) => ({ ...k, kaynak: undefined })) }))
    for (const g of gercek.gunler) expect(sade(bul(p, g.id)), g.id).toEqual(sade(g))
    // Her ders günü sırayla hafta sonuna taşınıp geri alınır, bütün konular bir yerde durur.
    const say = (i: Icerik) => i.gunler.filter((g) => g.tur === 'konu').flatMap((g) => g.konular.map((k) => `${k.kaynak}${k.kod}`)).sort()
    const dersler = gercek.gunler.filter((g) => g.tur === 'konu')
    dersler.forEach((g, n) => {
      const obur = dersler[(n + 7) % dersler.length]!
      const q = planUygula(gercek, [is({ gun: { [g.id]: obur.id, [obur.id]: g.id }, konu: { [`${g.id}:${g.konular[0]!.kod}`]: { g: dersler[(n + 3) % dersler.length]!.id } } })])
      expect(say(q)).toEqual(say(p))
      expect(cakisanlar(q)).toEqual([])
    })
  }, 60_000)
})
