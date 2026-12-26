import { describe, expect, it } from 'vitest'
import { anahtarCoz, durumHesapla } from '../../src/veri/bildirim'
import { icerikOku } from '../../src/veri/bildirimIcerik'
import { platformBul } from '../../src/veri/cihaz'

const kapsam = 'https://ornek.test/ymm/'

describe('cihaz', () => {
  it('platformu tanır', () => {
    expect(platformBul('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)')).toBe('ios')
    expect(platformBul('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios')
    expect(platformBul('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('mac')
    expect(platformBul('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android')
    expect(platformBul('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
  })
})

describe('bildirim durumu', () => {
  const o = { platform: 'ios', kurulu: true, destek: true, izin: 'granted', abone: true } as const
  it('her durumu ayırır', () => {
    expect(durumHesapla(o)).toBe('acik')
    expect(durumHesapla({ ...o, kurulu: false, destek: false })).toBe('once-kur')
    expect(durumHesapla({ ...o, destek: false })).toBe('desteklenmiyor')
    expect(durumHesapla({ ...o, izin: 'denied' })).toBe('engelli')
    expect(durumHesapla({ ...o, abone: false })).toBe('kapali')
    expect(durumHesapla({ ...o, platform: 'android', kurulu: false })).toBe('acik')
  })
  it('anahtarı çözer', () => expect([...anahtarCoz('_-8')]).toEqual([255, 239]))
})

describe('bildirim içeriği', () => {
  it('düzgün veriyi okur', () =>
    expect(icerikOku(JSON.stringify({ baslik: 'A', metin: 'B', adres: '#/gun/1', etiket: 'ders' }), kapsam)).toEqual({
      baslik: 'A', metin: 'B', adres: `${kapsam}#/gun/1`, etiket: 'ders',
    }))
  it('bozuk veride de bildirim üretir', () => {
    for (const ham of [undefined, '', '{', 'null', '[]', '{"baslik":5}']) expect(icerikOku(ham, kapsam).baslik, String(ham)).toBe('YMM Çalışma')
  })
  it('başka siteye yönlendirmez', () => {
    expect(icerikOku(JSON.stringify({ adres: 'https://kotu.test/' }), kapsam).adres).toBe(kapsam)
    expect(icerikOku(JSON.stringify({ adres: '/baska' }), kapsam).adres).toBe(kapsam)
  })
})
