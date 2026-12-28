import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Icerik } from '../../src/veri/icerik'
import { haftalar } from '../../src/veri/paket'
import { gunAdi } from '../../src/veri/takvim'

const d = (no: number) => ({ no, ad: 'x', sayfa: 1, boyut: 10 })
const g = (tarih: string, ek: object = {}) => ({ id: tarih, tarih, dosyalar: [d(1)], ...ek })

describe('hafta paketleri', () => {
  it('pazartesiden pazara; taşınan konunun dosyası yeni haftasında, aynı dosya bir kez', () => {
    globalThis.location ??= { origin: 'http://x' } as Location
    const i = { gunler: [g('2026-12-28'), g('2027-01-03'), g('2027-01-04', { ek_dosyalar: [{ gun: '2026-12-28', dosyalar: [d(1), d(2)] }] }), g('2027-01-05', { ek_dosyalar: [{ gun: '2026-12-28', dosyalar: [d(1)] }] }), g('2027-01-11', { dosyalar: [] })] } as unknown as Icerik
    expect(haftalar(i).map((h) => [h.pazartesi, h.dosyalar.map((x) => `${x.gun}/${x.d.no}`)])).toEqual([
      ['2026-12-28', ['2026-12-28/1', '2027-01-03/1']],
      ['2027-01-04', ['2027-01-04/1', '2026-12-28/1', '2026-12-28/2', '2027-01-05/1']],
    ])
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek program: günlerin bütün dosyaları bir haftada', async () => {
    globalThis.location ??= { origin: 'http://x' } as Location
    // @ts-expect-error düz JavaScript modülü
    const h = (await import('../../araclar/icerik.mjs')).icerikHazirla()
    const l = haftalar({ gunler: h.gunler.map((x: { veri: { tarih: string } }) => ({ dosyalar: [], ...x.veri, id: x.veri.tarih })) } as unknown as Icerik)
    expect(l.every((x) => gunAdi(x.pazartesi) === 'Pazartesi')).toBe(true)
    expect(l.reduce((a, x) => a + x.dosyalar.length, 0)).toBe(335) // iki ortak dosya güne bağlı değil
  }, 60_000)
})
