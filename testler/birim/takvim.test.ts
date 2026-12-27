import { describe, expect, it } from 'vitest'
import type { Gun, Icerik } from '../../src/veri/icerik'
import { bugunTarih, durumBul, gunEkle, gunFarki, neZaman, soruAdi, uzunTarih } from '../../src/veri/takvim'

const g = (tarih: string, tur: Gun['tur'], bitis?: string) => ({ tarih, tur, bitis }) as Gun
const icerik = {
  program: { bitis: '2027-04-09' },
  gunler: [g('2026-12-28', 'konu'), g('2027-01-01', 'tatil'), g('2027-01-02', 'haftasonu', '2027-01-03'), g('2027-01-04', 'konu'), g('2027-03-06', 'tatil', '2027-03-14'), g('2027-04-09', 'kamp')],
} as unknown as Icerik

describe('takvim', () => {
  it('Türkiye tarihini verir', () => {
    expect(bugunTarih(new Date('2026-12-27T20:59:00Z'))).toBe('2026-12-27')
    expect(bugunTarih(new Date('2026-12-27T21:00:00Z'))).toBe('2026-12-28')
  })
  it('gün hesabı ay ve yıl sınırında doğru', () => {
    expect(gunEkle('2026-12-31', 1)).toBe('2027-01-01')
    expect(gunFarki('2026-12-27', '2027-04-10')).toBe(104)
    expect(uzunTarih('2026-12-28')).toBe('28 Aralık 2026 Pazartesi')
  })
  it('bugünü ve sıradakini bulur', () => {
    expect(durumBul(icerik, '2026-12-27')).toMatchObject({ bugun: undefined, siradaki: { tarih: '2026-12-28' }, sinavaKalan: 104 })
    expect(durumBul(icerik, '2026-12-28').bugun?.tarih).toBe('2026-12-28')
    expect(durumBul(icerik, '2027-01-01')).toMatchObject({ bugun: { tur: 'tatil' }, siradaki: { tarih: '2027-01-04' } })
    expect(durumBul(icerik, '2027-01-03').bugun?.tarih).toBe('2027-01-02')
    expect(durumBul(icerik, '2027-03-14').bugun?.tur).toBe('tatil')
    expect(durumBul(icerik, '2027-04-12')).toMatchObject({ bugun: undefined, siradaki: undefined, sinavaKalan: -2 })
  })
  it('yazıları kurar', () => {
    expect(neZaman('2026-12-28', '2026-12-27')).toBe('Yarın')
    expect(neZaman('2026-12-20', '2026-12-27')).toBe('7 gün önce')
    expect(soruAdi('G2026-1#1.C-3')).toBe('2026/1, soru 1.C-3')
    expect(soruAdi('R2009-2A#4')).toBe('2009/2A, soru 4')
  })
})
