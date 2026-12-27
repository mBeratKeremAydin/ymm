import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Gun, Icerik } from '../../src/veri/icerik'
import { eksikKonular, ilerleme, ilkBosHaftaSonu, kacanGunler, kaydir } from '../../src/veri/ilerleme'
import type { Kayitlar } from '../../src/veri/kayit'
import { cakisanlar, planUygula, sirasiBozulan, type Islem } from '../../src/veri/plan'
import { sonYediGun, sureler, sureYaz, toplamMs } from '../../src/veri/sure'
import { gunFarki } from '../../src/veri/takvim'

const k = (isaret: string[] = []): Kayitlar => ({ satir: {}, kisiler: {}, bekleyen: Object.fromEntries(isaret.map((a) => [`adim:${a}`, { deger: { t: true }, an: 1 }])) })
const gun = (tarih: string, kod: string[], ek: object = {}) => ({ id: tarih, tarih, tur: 'konu', gun: '', etiket: '', ders: ['A'], konular: kod.map((x) => ({ kod: x, baslik: x, bolum: 'tam' })), dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [], ...ek }) as unknown as Gun
const asil = {
  program: { baslangic: '2026-12-28', bitis: '2027-01-18', dersler: {} }, konular: {},
  gunler: [
    gun('2026-12-28', ['A1', 'A2']), gun('2026-12-29', ['A2', 'A3']), gun('2026-12-30', ['A4']), gun('2026-12-31', ['A5']),
    gun('2027-01-01', [], { tur: 'tatil' }), gun('2027-01-02', ['A1'], { tur: 'haftasonu', bitis: '2027-01-03' }), gun('2027-01-04', ['B1']), gun('2027-01-18', ['A1'], { tur: 'kamp' }),
  ],
} as unknown as Icerik
const uygula = (i: Icerik, ...x: Partial<Islem>[]) => planUygula(i, x.map((y, n) => ({ an: n, kim: '', yazi: '', ...y })))

describe('kaçan gün', () => {
  const p = uygula(asil)
  it('yalnız konusu eksik geçmiş ders günleri sorulur', () => {
    expect(kacanGunler(p, k(), '2026-12-28')).toEqual([])
    expect(kacanGunler(p, k(['2026-12-28:A1']), '2026-12-30').map((g) => g.id)).toEqual(['2026-12-28', '2026-12-29'])
    // Konular bitmişse rapor eksik diye gün kaçmış sayılmaz.
    expect(kacanGunler(p, k(['2026-12-28:A1', '2026-12-28:A2']), '2026-12-29')).toEqual([])
    expect(kacanGunler(uygula(asil, { atla: { '2026-12-28': true } }), k(), '2026-12-29')).toEqual([])
    expect(kacanGunler(p, k(), '2027-02-01').every((g) => g.tur === 'konu')).toBe(true)
  })
  it('kaydırma ilk boş hafta sonunda durur, başlanmış güne dokunmaz', () => {
    const g = p.gunler[0]!
    expect(ilkBosHaftaSonu(p, g, '2026-12-29')).toBe('2027-01-02')
    expect(kaydir(p, k(), g, '2026-12-29')).toEqual({ '2026-12-28': '2026-12-29', '2026-12-29': '2026-12-30', '2026-12-30': '2026-12-31', '2026-12-31': '2027-01-02' })
    expect(kaydir(p, k(['2026-12-29:A3']), g, '2026-12-29')).toEqual({ '2026-12-28': '2026-12-30', '2026-12-30': '2026-12-31', '2026-12-31': '2027-01-02' })
    expect(kaydir(p, k(), g, '2027-01-02')).toBeUndefined()
    const dolu = uygula(asil, { gun: { '2026-12-31': '2027-01-02' } })
    expect(ilkBosHaftaSonu(dolu, g, '2026-12-29')).toBe('2027-01-03')
  })
  it('ilerleme: bölünen konu iki yarısı bitince sayılır', () => {
    const a = ilerleme(p, k(['2026-12-28:A1', '2026-12-28:A2']), '2026-12-30')
    expect(a.konu).toEqual({ biten: 1, toplam: 6 })
    expect(a.planlanan).toEqual({ biten: 1, toplam: 3 })
    expect(a.dersler).toEqual([{ ders: 'A', biten: 1, toplam: 5 }, { ders: 'B', biten: 0, toplam: 1 }])
    expect(ilerleme(p, k(['2026-12-28:A2', '2026-12-29:A2']), '2026-12-30').konu.biten).toBe(1)
    expect(eksikKonular(p.gunler[0]!, k(['2026-12-28:A1'])).map((x) => x.kod)).toEqual(['A2'])
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek program: hangi gün kaçarsa kaçsın kaydırma sırayı ve tatilleri korur', async () => {
    // @ts-expect-error düz JavaScript modülü
    const h = (await import('../../araclar/icerik.mjs')).icerikHazirla()
    const bos = { ders: [], konular: [], dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [] }
    const asil = { program: h.genel.find((g: { ad: string }) => g.ad === 'program').veri, konular: {}, gunler: h.gunler.map((g: { veri: Gun }) => ({ ...bos, ...g.veri, id: g.veri.tarih })) } as Icerik
    const p = uygula(asil)
    expect(ilerleme(p, k(), '2026-12-28')).toMatchObject({ konu: { toplam: 101 }, tekrar: { toplam: 10 }, kamp: { toplam: 19 } })
    const dersler = p.gunler.filter((g) => g.tur === 'konu')
    const sabit = (i: Icerik) => i.gunler.filter((g) => g.tur !== 'konu').map((g) => g.id + g.tarih)
    let kayan = 0
    dersler.slice(0, -1).forEach((g, n) => {
      const bugun = dersler[n + 1]!.tarih
      const isaret = k(dersler.slice(0, n).flatMap((d) => d.konular.map((x) => `${d.id}:${x.kod}`)))
      expect(kacanGunler(p, isaret, bugun).map((x) => x.id)).toEqual([g.id])
      const y = kaydir(p, isaret, g, bugun)
      if (!y) return
      kayan++
      const q = uygula(asil, { gun: y })
      expect(q.gunler.filter((x) => x.tur === 'konu').map((x) => x.id), g.id).toEqual(dersler.map((x) => x.id))
      expect(cakisanlar(q)).toEqual([])
      expect(sirasiBozulan(q)).toEqual([])
      expect(sabit(q)).toEqual(sabit(p))
      expect(kacanGunler(q, isaret, bugun)).toEqual([])
      expect(Object.values(y).every((t) => gunFarki(bugun, t) >= 0 && gunFarki(bugun, t) < 22)).toBe(true)
    })
    console.log(`${dersler.length} ders günü, kaydırılabilen ${kayan}`)
    expect(kayan).toBeGreaterThan(45)
  }, 60_000)
})

describe('süre', () => {
  const an = (s: string) => Date.parse(`2026-12-28T${s}:00+03:00`)
  it('çakışan sayaç bir kez sayılır, silinen sayılmaz', () => {
    const kayit = { satir: {}, kisiler: {}, bekleyen: {
      'sure:a': { an: 1, deger: { bas: an('10:00'), bit: an('11:30') } }, 'sure:b': { an: 1, deger: { bas: an('11:00'), bit: an('12:00') } },
      'sure:c': { an: 1, deger: { bas: an('13:00') } }, 'sure:d': { an: 1, deger: { bas: an('08:00'), bit: an('09:00'), sil: true } } } } as Kayitlar
    const l = sureler(kayit)
    expect(l).toHaveLength(3)
    expect(sureYaz(toplamMs(l, an('13:05')))).toBe('2 sa 5 dk')
    expect(sonYediGun(l, '2026-12-29', an('13:05')).map((g) => [g.tarih, g.ms > 0])).toContainEqual(['2026-12-28', true])
    expect([sureYaz(59_999), sureYaz(3_600_000)]).toEqual(['0 dk', '1 sa'])
  })
})
