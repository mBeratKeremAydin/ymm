import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { haftaGunleri, haftaPromptu, haftaTopla, konuZorluklari } from '../../src/veri/hafta'
import type { Gun, Icerik } from '../../src/veri/icerik'
import type { Kayitlar } from '../../src/veri/kayit'
import { planUygula, type Islem } from '../../src/veri/plan'

const bos = { dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [], konular: [] }
const gun = (tarih: string, kod: string[], ek: object = {}) => ({ ...bos, id: tarih, tarih, tur: 'konu', ders: ['A'], konular: kod.map((x) => ({ kod: x, baslik: `${x} adı`, bolum: 'tam' })), ...ek }) as unknown as Gun
const asil = {
  program: { baslangic: '2026-12-28', bitis: '2027-04-09', dersler: { A: { ad: 'Ders A' } } }, konular: {},
  gunler: [
    gun('2026-12-28', ['A1']), gun('2026-12-29', ['A2']), gun('2026-12-31', ['A3']), gun('2027-01-01', [], { tur: 'tatil' }),
    gun('2027-01-02', ['A1', 'A2', 'A3'], { tur: 'haftasonu', bitis: '2027-01-03', ders_adi: 'Ders A' }),
    gun('2027-01-04', ['A4']), gun('2027-01-09', ['A4'], { tur: 'haftasonu', bitis: '2027-01-10' }), gun('2027-04-09', ['A1'], { tur: 'kamp' }),
  ],
} as unknown as Icerik
const uygula = (...x: Partial<Islem>[]) => planUygula(asil, x.map((y, n) => ({ an: n, kim: '', yazi: '', ...y })))
const kayit = (d: Record<string, object>) => ({ satir: {}, kisiler: {}, bekleyen: Object.fromEntries(Object.entries(d).map(([a, deger]) => [a, { an: 1, deger }])) }) as unknown as Kayitlar
const rapor = (ek: object) => ({ konu: [], zor: [], soru: [], tekrar: [], an: 1, ...ek })
const k = kayit({
  'adim:2026-12-28:A1': { t: true },
  'rapor:2026-12-28:aa': rapor({
    zor: [{ kod: 'A1', nokta: 'Sınır', anlasildi: 'evet' }, { kod: 'A1', nokta: 'Oran', anlasildi: 'hayir' }, { kod: 'A1', nokta: 'Süre', anlasildi: 'hayir' }],
    soru: [{ kod: 'A1', soru: '2026/1', sonuc: 'eksik' }, { kod: 'A1', soru: '2025/1', sonuc: 'dogru' }],
    tekrar: [{ kod: 'A1', madde: 'oran.' }, { kod: 'A1', madde: 'Tanım' }],
  }),
  'rapor:2026-12-29:bb': rapor({ zor: [{ kod: 'A1', nokta: 'süre', anlasildi: 'kismen' }], soru: [{ kod: 'A2', soru: '2024/1', sonuc: 'yanlis' }] }),
  'rapor:2027-01-04:cc': rapor({ zor: [{ kod: 'A4', nokta: 'Başka hafta', anlasildi: 'hayir' }] }),
  'rapor:2026-12-31:dd': rapor({ sil: true, zor: [{ kod: 'A3', nokta: 'Kaldırılan', anlasildi: 'hayir' }] }),
})
const bul = (i: Icerik, id: string) => i.gunler.find((g) => g.id === id)!

describe('hafta toplama', () => {
  it('yalnız o haftanın raporları; önce anlaşılmayan, yinelenen tek, doğru soru yok', () => {
    const p = uygula()
    const h = haftaTopla(p, k, bul(p, '2027-01-02'), '2027-01-02')
    expect(h.zor.map((x) => `${x.nokta} ${x.anlasildi}`)).toEqual(['Oran hayir', 'süre kismen', 'Sınır evet'])
    expect(h.soru.map((x) => x.soru)).toEqual(['2024/1', '2026/1'])
    expect(h.tekrar.map((x) => x.madde)).toEqual(['Tanım'])
    expect(h.raporsuz.map((g) => g.id)).toEqual(['2026-12-31'])
    expect(h.eksikKonu.map((x) => x.konu.kod)).toEqual(['A2', 'A3'])
  })
  it('gelmemiş ve bugünkü ders eksik sayılmaz, hiç raporsuz hafta da toplanır', () => {
    const p = uygula()
    expect(haftaTopla(p, kayit({}), bul(p, '2027-01-02'), '2026-12-29').raporsuz.map((g) => g.id)).toEqual(['2026-12-28'])
    const h = haftaTopla(p, kayit({}), bul(p, '2027-01-02'), '2027-01-02')
    expect([h.raporsuz.length, h.zor.length, h.eksikKonu.length]).toEqual([3, 0, 3])
  })
  it('hafta sonuna ve sonraki haftaya taşınan ders doğru haftaya girer', () => {
    const cts = uygula({ gun: { '2026-12-28': '2027-01-02' } })
    expect(haftaGunleri(cts, bul(cts, '2027-01-02')).map((g) => g.id)).toEqual(['2026-12-29', '2026-12-31', '2026-12-28'])
    const sonra = uygula({ gun: { '2026-12-28': '2027-01-04', '2027-01-04': '2026-12-28' } })
    expect(haftaGunleri(sonra, bul(sonra, '2027-01-09')).map((g) => g.id)).toEqual(['2026-12-28'])
  })
  it('kampta konunun bütün geçmişi', () => {
    expect(konuZorluklari(k, ['A1'])).toMatchObject({ zor: [{ nokta: 'Oran' }, { nokta: 'süre' }, { nokta: 'Sınır' }], soru: [{ soru: '2026/1' }] })
    expect(konuZorluklari(k, ['A3']).zor).toEqual([])
  })
  it('kalıp: dolu bölümler yerleşir, boş bölüm başlığıyla çıkar', () => {
    const p = uygula()
    const kalip = 'Uydurma {TARIH}\n{DERSLER}\n\nBİR\n{ZOR}\n\nİKİ\n{RAPORSUZ}\n\nSon'
    const g = bul(p, '2027-01-02')
    expect(haftaPromptu(kalip, g, haftaTopla(p, k, g, '2027-01-02'))).toBe('Uydurma 2 Ocak Cumartesi\nDers A\n\nBİR\n- A1: Oran (anlaşılmadı)\n- A1: süre (kısmen anlaşıldı)\n- A1: Sınır (sonunda anlaşıldı)\n\nİKİ\n- 31 Aralık Perşembe: A3\n\nSon')
    expect(haftaPromptu(kalip, g, haftaTopla(p, kayit({}), g, '2026-12-28'))).toBe('Uydurma 2 Ocak Cumartesi\nDers A\n\nSon')
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek program: her ders günü tam bir haftada, konular haftanınkiyle aynı', async () => {
    // @ts-expect-error düz JavaScript modülü
    const h = (await import('../../araclar/icerik.mjs')).icerikHazirla()
    const i = { program: h.genel.find((g: { ad: string }) => g.ad === 'program').veri, konular: {}, gunler: h.gunler.map((g: { veri: Gun }) => ({ ...bos, ...(g.veri as Partial<Gun>), id: g.veri.tarih })) } as unknown as Icerik
    const p = planUygula(i, [])
    const haftalar = p.gunler.filter((g) => g.tur === 'haftasonu')
    const gunler = haftalar.flatMap((g) => haftaGunleri(p, g).map((x) => x.id))
    expect(gunler).toEqual(p.gunler.filter((g) => g.tur === 'konu').map((g) => g.id))
    for (const g of haftalar) expect([...new Set(haftaGunleri(p, g).flatMap((x) => x.konular.map((y) => y.kod)))].sort(), g.id).toEqual(g.konular.map((x) => x.kod).sort())
  })
})
