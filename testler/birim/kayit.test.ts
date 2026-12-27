import { describe, expect, it } from 'vitest'
import { adimlar, gunHali } from '../../src/veri/adim'
import type { Gun } from '../../src/veri/icerik'
import { birlestir, type Kayit, type Kayitlar } from '../../src/veri/kayit'

const s = (anahtar: string, t: boolean, zaman: string): Kayit => ({ anahtar, deger: { t }, kullanici: 'x', zaman })

describe('kayıt', () => {
  it('yalnız daha yeni satır alınır, değişmeyince aynı nesne döner', () => {
    const e = { a: s('a', true, '2026-12-28T10:00:00.000Z') }
    expect(birlestir(e, [s('a', false, '2026-12-28T09:00:00+00:00')])).toBe(e)
    expect(birlestir(e, [s('a', false, '2026-12-28T13:00:01+03:00')]).a!.deger.t).toBe(false)
  })
  it('günün hâli', () => {
    const g = { id: '2026-12-28', tarih: '2026-12-28', tur: 'konu', konular: [{ kod: 'A1', baslik: 'x', bolum: 'ilk' }], sorular: [], kurs_sorulari: [] } as unknown as Gun
    expect(adimlar(g).map((a) => a.anahtar)).toEqual(['adim:2026-12-28:A1', 'adim:2026-12-28:rapor'])
    const k: Kayitlar = { satir: {}, bekleyen: {}, kisiler: {} }
    expect(gunHali(g, k)).toBe('bos')
    k.satir['adim:2026-12-28:A1'] = s('', true, '')
    expect(gunHali(g, k)).toBe('yarim')
    k.bekleyen['adim:2026-12-28:rapor'] = { deger: { t: true }, an: 1 }
    expect(gunHali(g, k)).toBe('tamam')
    k.bekleyen['adim:2026-12-28:A1'] = { deger: { t: false }, an: 1 }
    expect(gunHali(g, k)).toBe('yarim')
  })
})
