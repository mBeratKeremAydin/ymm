import { describe, expect, it } from 'vitest'
import type { Gun, Icerik } from '../../src/veri/icerik'
import { gunUyar, kirp, SINIR, type Hazir } from '../../src/veri/rapor'
import { bosMu, raporCoz } from '../../src/veri/raporCoz'

const coz = (s: string, ad = '') => raporCoz(s.split('\n'), (k) => ['A1', 'A2', 'B10'].includes(k), ad)

describe('rapor okuma', () => {
  it('düzgün satırlar', () => {
    const r = coz(`1. GÜNÜN ÖZETİ
A1 konusu çalışıldı | bu satır kayıt değil
#RAPOR | 2026-12-28 | A
#KONU | A1 | çalışıldı
#KONU | A2 | çalışılmadı
#ZOR | A1 | kısmen | İstisna sınırı
#SORU | 2026/1 soru 2 | A2 | doğru
#TEKRAR | A1 | Oranlar`)
    expect(r).toEqual({
      tarih: '2026-12-28', konu: [{ kod: 'A1', durum: 'calisildi' }, { kod: 'A2', durum: 'calisilmadi' }], zor: [{ kod: 'A1', anlasildi: 'kismen', nokta: 'İstisna sınırı' }],
      soru: [{ soru: '2026/1 soru 2', kod: 'A2', sonuc: 'dogru' }], tekrar: [{ kod: 'A1', madde: 'Oranlar' }], okunamayan: [],
    })
  })
  it('kırılan satır, sayfa numarası, köşeli parantez, büyük harf ve ters bölü sorun olmaz', () => {
    const r = coz(`• #KONU | [a1] | ÇALIŞILDI
Sayfa 3 / 4
\\#ZOR \\| B10 \\| HAYIR \\| İlk yarısı burada
devamı alt satırda
3
#KONU｜A2｜Kısmen çalışıldı
#SORU | Yok`.replace('\\#', '#'))
    expect(r.konu).toEqual([{ kod: 'A1', durum: 'calisildi' }, { kod: 'A2', durum: 'kismen' }])
    expect(r.zor).toEqual([{ kod: 'B10', anlasildi: 'hayir', nokta: 'İlk yarısı burada devamı alt satırda' }])
    expect(r.okunamayan).toEqual([])
  })
  it('tek paragrafta yan yana yazılan satırlar', () => {
    const r = coz(`8. KAYIT SATIRLARI
#RAPOR | 2026-12-28 | A #KONU | A1 | çalışıldı #KONU | A2 | kısmen #SORU | 2026/1
Soru 1 (C-3) | A1 | doğru #SORU | 2025/3 Soru 1 | A1 | yanlış #TEKRAR | A1 | Birinci madde
sayılmayan haller (md. 3–6). #TEKRAR |
A2 | Sınır (md. 9/9). • #ZOR | A2 | hayır | Zor nokta #TEKRAR
| B10 | Son madde
28.12.2026 Pazartesi — Uydurma Ders Gün Sonu Raporu
Page 4 of 4`)
    expect(r).toEqual({
      tarih: '2026-12-28', konu: [{ kod: 'A1', durum: 'calisildi' }, { kod: 'A2', durum: 'kismen' }], zor: [{ kod: 'A2', anlasildi: 'hayir', nokta: 'Zor nokta' }],
      soru: [{ soru: '2026/1 Soru 1 (C-3)', kod: 'A1', sonuc: 'dogru' }, { soru: '2025/3 Soru 1', kod: 'A1', sonuc: 'yanlis' }],
      tekrar: [{ kod: 'A1', madde: 'Birinci madde sayılmayan haller (md. 3–6).' }, { kod: 'A2', madde: 'Sınır (md. 9/9). •' }, { kod: 'B10', madde: 'Son madde' }], okunamayan: [],
    })
  })
  it('doldurulmamış kalıp ve bilinmeyen kod bilgi sayılmaz, okunamadı diye görünür', () => {
    const r = coz(`#KONU | [konu kodu] | [çalışıldı / kısmen / çalışılmadı]
#KONU | A1 | [çalışıldı / kısmen / çalışılmadı]
#KONU | Z9 | çalışıldı
#SORU | 2026/1 | A1 | belki
#ZOR | A1 | evet |`)
    expect(bosMu(r)).toBe(true)
    expect(r.okunamayan).toHaveLength(5)
  })
  it('yinelenen satır bir kez, aynı konunun son durumu geçerli', () => {
    const r = coz('#SORU | 2026/1 | A1 | doğru\n#SORU | 2026/1 | A1 | doğru\n#KONU | A1 | kısmen\n#KONU | A1 | çalışıldı Gün Sonu Raporu')
    expect([r.soru.length, r.konu]).toEqual([1, [{ kod: 'A1', durum: 'calisildi' }]])
  })
  it('Türkçe harfi bozulmuş satırlar', () => {
    const r = coz('#KONU | A1 | çalnnnldn\n#KONU | A2 | çalnnnlmadn\n#ZOR | A1 | haynr | x\n#ZOR | A2 | k■smen | x\n#SORU | 1 | A1 | donru\n#SORU | 2 | A1 | yanlnn')
    expect(r.konu.map((x) => x.durum)).toEqual(['calisildi', 'calisilmadi'])
    expect(r.zor.map((x) => x.anlasildi)).toEqual(['hayir', 'kismen'])
    expect(r.soru.map((x) => x.sonuc)).toEqual(['dogru', 'yanlis'])
    expect(r.okunamayan).toEqual([])
  })
  it('tarih: satırdan, yoksa dosya adından', () => {
    expect(coz('#RAPOR | 28.12.2026 | A').tarih).toBe('2026-12-28')
    expect(coz('', 'deneme 2026-12-30 (1).pdf').tarih).toBe('2026-12-30')
    expect(coz('#RAPOR | 2026-12-28 | A', '2026-12-30.pdf').tarih).toBe('2026-12-28')
    expect(coz('', 'rapor.pdf').tarih).toBeUndefined()
  })
  it('en uzun rapor bile sunucunun kayıt sınırına sığar', () => {
    const y = 'ş'.repeat(5000)
    const c = <T>(x: T) => Array.from({ length: 200 }, () => x)
    const r = kirp({ konu: c({ kod: 'KV10', durum: 'calisilmadi' as const }), zor: c({ kod: 'KV10', nokta: y, anlasildi: 'kismen' as const }), soru: c({ soru: y, kod: 'KV10', sonuc: 'yanlis' as const }), tekrar: c({ kod: 'KV10', madde: y }) })
    // jsonb metninde her virgül ve iki noktadan sonra boşluk bulunur.
    expect(JSON.stringify({ ...r, ad: 'a'.repeat(120), kim: 'k'.repeat(36), sayfa: 100, boyut: 20_000_000, an: Date.now(), okunamayan: 999, elle: true }, null, 1).replace(/\n\s*/g, ' ').length).toBeLessThan(20_000)
    expect(r.zor).toHaveLength(SINIR.zor)
  })
  it('gün denetimi: taşınan günde iki tarih de geçerli', () => {
    const g = (id: string, tarih = id) => ({ id, tarih, tur: 'konu', konular: [{}] }) as unknown as Gun
    const i = { gunler: [g('2026-12-28', '2027-01-02'), g('2026-12-29')] } as Icerik
    const h = (tarih?: string) => ({ okunan: { tarih } }) as Hazir
    expect([gunUyar(h('2026-12-28'), i.gunler[0]!, i).uyar, gunUyar(h('2027-01-02'), i.gunler[0]!, i).uyar, gunUyar(h(), i.gunler[0]!, i).uyar]).toEqual([true, true, true])
    expect(gunUyar(h('2026-12-29'), i.gunler[0]!, i)).toMatchObject({ uyar: false, dogru: { id: '2026-12-29' } })
    expect(gunUyar(h('2027-03-01'), i.gunler[0]!, i)).toEqual({ uyar: false, tarih: '2027-03-01', dogru: undefined })
  })
})
