import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gonderilecekler, tur, type Bag, type Kisi } from '../../src/veri/hatirlatma'
import type { Gun, Icerik } from '../../src/veri/icerik'
import type { Kayitlar } from '../../src/veri/kayit'

const A = { kullanici: 'a', ad: '', rol: 'calisan' } as Kisi
const T = { kullanici: 't', ad: '', rol: 'takipci' } as Kisi
const bos = { dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [] }
const gun = (tarih: string, ek: object = {}) => ({ ...bos, id: tarih, tarih, tur: 'konu', ders: ['A'], konular: [{ kod: 'A1', baslik: 'Bir', bolum: 'tam' }], ...ek }) as unknown as Gun
const asil = {
  program: { baslangic: '2026-12-28', bitis: '2027-04-09', dersler: { A: { ad: 'Ders A', kisa: 'A dersi' } } }, konular: {},
  gunler: [gun('2026-12-28'), gun('2026-12-29'), gun('2027-01-01', { tur: 'tatil', konular: [] }), gun('2027-01-02', { tur: 'haftasonu', bitis: '2027-01-03' }), gun('2027-01-04'), gun('2027-04-09', { tur: 'kamp', tur_no: 2 })],
} as unknown as Icerik
const kayit = (deger: Record<string, object> = {}, zaman = '2026-12-28T12:00:00Z'): Kayitlar =>
  ({ bekleyen: {}, kisiler: {}, satir: Object.fromEntries(Object.entries(deger).map(([anahtar, d]) => [anahtar, { anahtar, deger: d, kullanici: 'a', zaman }])) }) as Kayitlar
const bak = (tarih: string, saat: string, k = kayit(), i = asil) => gonderilecekler(i, k, [A, T], new Date(`${tarih}T${saat}:00+03:00`)).map((h) => `${h.kullanici} ${h.anahtar}`)
const D = 'a ders:2026-12-28:2026-12-28'
const R = 'a rapor:2026-12-28:2026-12-28'
const islem = (x: object) => ({ 'plan:1': { an: 1, kim: 'a', yazi: '', ...x } })

describe('hatırlatma saatleri', () => {
  it('ders 09:30–10:00, rapor 16:30–19:30 arasında', () => {
    const p = ['09:29', '09:30', '09:59', '10:00', '16:29', '16:30', '19:29', '19:30'].map((s) => bak('2026-12-28', s))
    expect(p).toEqual([[], [D], [D], [], [], [R], [R], []])
    expect(bak('2026-12-27', '09:30')).toEqual([])
  })
  it('genel ve tek günlük saat değişikliği; gece yarısı sınırı', () => {
    const genel = kayit({ 'ayar:saat': { bas: '13:00', bit: '18:00' } })
    expect([bak('2026-12-28', '09:30', genel), bak('2026-12-28', '12:30', genel), bak('2026-12-28', '18:30', genel)]).toEqual([[], [D], [R]])
    const tek = kayit(islem({ saat: { '2026-12-28': { bas: '08:00', bit: '23:45' } } }))
    expect([bak('2026-12-28', '07:30', tek), bak('2026-12-28', '23:30', tek), bak('2026-12-29', '09:30', tek).length]).toEqual([[D], [R], 1])
  })
  it('tatil, taşınan, atlanan ve boşalan gün', () => {
    expect(bak('2027-01-01', '09:30')).toEqual([])
    const tasindi = kayit(islem({ gun: { '2026-12-28': '2027-01-02' } }))
    expect(bak('2026-12-28', '09:30', tasindi)).toEqual([])
    expect(bak('2027-01-02', '09:30', tasindi).sort()).toEqual(['a ders:2027-01-02:2026-12-28', 'a tekrar:2027-01-02:2027-01-02'])
    expect(bak('2026-12-28', '16:30', kayit(islem({ atla: { '2026-12-28': true } })))).toEqual([])
    expect(bak('2026-12-28', '09:30', kayit(islem({ konu: { '2026-12-28:A1': { g: '2026-12-29' } } })))).toEqual([])
    expect(bak('2026-12-28', '09:30', kayit(islem({ gun: { '2026-12-28': '2027-01-02' }, geri: 'a' })))).toEqual([D])
  })
  it('rapor yüklendiyse ya da işaretlendiyse hatırlatılmaz, kaldırıldıysa hatırlatılır', () => {
    const r = 'rapor:2026-12-28:0123456789abcdef'
    expect(bak('2026-12-28', '16:30', kayit({ [r]: { kim: 'a' } }))).toEqual(['t haber:2026-12-28:0123456789abcdef'])
    expect(bak('2026-12-28', '16:30', kayit({ 'adim:2026-12-28:rapor': { t: true } }))).toEqual([])
    expect(bak('2026-12-28', '16:30', kayit({ [r]: { kim: 'a', sil: true } }))).toEqual([R])
    // Kendi yüklediği rapor kişiye haber verilmez; bir günden eski rapor da.
    expect(bak('2026-12-28', '16:30', kayit({ [r]: { kim: 't' } }))).toEqual([])
    expect(bak('2026-12-30', '16:30', kayit({ [r]: { kim: 'a' } }))).toEqual([])
  })
  it('cumartesi sorusu bir kez, cevap verilince gitmez; pazar gitmez', () => {
    const S = 'a tekrar:2027-01-02:2027-01-02'
    expect([bak('2027-01-02', '09:29'), bak('2027-01-02', '09:30'), bak('2027-01-03', '09:30')]).toEqual([[], [S], []])
    for (const c of ['evet', 'hayir']) expect(bak('2027-01-02', '09:30', kayit({ 'tekrar:2027-01-02': { c } }))).toEqual([])
    expect(bak('2027-01-02', '09:30', kayit({ 'tekrar:2027-01-02': { c: null } }))).toEqual([S])
  })
  it('kapatılan tür gitmez, diğerleri gider; kampta da çalışır', () => {
    const k = kayit({ 'ayar:bildirim:a': { ders: false } })
    expect([bak('2026-12-28', '09:30', k), bak('2026-12-28', '16:30', k)]).toEqual([[], [R]])
    expect(bak('2027-04-09', '09:30')).toEqual(['a ders:2027-04-09:2027-04-09'])
  })
  it('önemli tarihler: günü ve saati gelince ilgili kişiye, yapıldı denince susar', () => {
    const B = (t: string) => [`a tarih:basvuru:${t}`, `t tarih:basvuru:${t}`]
    const p = ['08:59', '09:00', '20:59', '21:00'].map((s) => bak('2027-01-18', s))
    expect(p).toEqual([[], B('2027-01-18'), B('2027-01-18'), []])
    expect([bak('2027-01-17', '09:00'), bak('2027-01-19', '09:00'), bak('2027-02-11', '09:00')]).toEqual([[], [], []])
    for (const t of ['2027-02-01', '2027-02-08', '2027-02-10']) expect(bak(t, '09:00')).toEqual(B(t))
    expect(bak('2027-02-10', '09:00', kayit({ 'tarih:basvuru': { t: true } }))).toEqual([])
    expect(bak('2027-01-04', '09:00')).toEqual(['t tarih:tutarlar:2027-01-04'])
    expect(bak('2027-02-10', '09:00', kayit({ 'ayar:bildirim:a': { tarih: false } }))).toEqual(['t tarih:basvuru:2027-02-10'])
    expect(gonderilecekler(asil, kayit(), [A], new Date('2027-02-10T06:00:00Z'))[0]!.icerik.metin).toMatch(/^Bugün son gün\. /)
  })
  it('bilgisayarın saat dilimi sonucu değiştirmez', () => {
    expect(gonderilecekler(asil, kayit(), [A], new Date('2026-12-28T06:30:00Z'))[0]).toMatchObject({ omur: 1800, icerik: { baslik: 'Bugünkü ders: A dersi', metin: '10.00 – 16.00. A1 Bir', adres: '#/gun/2026-12-28' } })
  })
  it.runIf(existsSync('yerel/notrle.json'))('gerçek program: 5 dakikalık turlarla bütün program', async () => {
    // @ts-expect-error düz JavaScript modülü
    const h = (await import('../../araclar/icerik.mjs')).icerikHazirla()
    const i = { program: h.genel.find((g: { ad: string }) => g.ad === 'program').veri, konular: {}, gunler: h.gunler.map((g: { veri: Gun }) => ({ ...bos, konular: [], ...(g.veri as Partial<Gun>), id: g.veri.tarih })) } as unknown as Icerik
    const defter = new Set<string>()
    for (let t = Date.parse('2026-12-27T21:00:00Z'); t < Date.parse('2027-04-10T21:00:00Z'); t += 300_000) {
      const s = new Date(t).toISOString().slice(11, 16)
      // Hesap pahalı; yalnız sınırların çevresi ve her saat başı denenir.
      if (!/^(06:(2|3)|07:0|13:(2|3)|16:3)|:00$/.test(s)) continue
      for (const x of gonderilecekler(i, kayit(), [A, T], new Date(t))) defter.add(x.anahtar)
    }
    const say = (x: string) => [...defter].filter((a) => a.startsWith(x)).length
    expect([say('ders:'), say('rapor:'), say('tekrar:'), say('haber:')]).toEqual([73, 73, 10, 0])
    expect([...defter].some((a) => a.includes(':2027-01-01') || /:2027-03-(0[6-9]|1[0-4]):/.test(a))).toBe(false)
  }, 60_000)
})

describe('gönderme turu', () => {
  const kur = (gonder: Bag['gonder'], cihaz = ['a']) => {
    const defter = new Set<string>()
    let okuma = 0
    const bag: Bag = {
      cihazli: async () => new Set(cihaz),
      oku: async () => (okuma++, { asil, kayitlar: kayit(), kisiler: [A, T] }),
      ayir: async (a, k) => !defter.has(a + k) && Boolean(defter.add(a + k)),
      birak: async (a, k) => void defter.delete(a + k),
      gonder,
    }
    return { bag, okuma: () => okuma }
  }
  const an = new Date('2026-12-28T06:30:00Z')
  it('aynı bildirim, turlar üst üste binse de bir kez gider', async () => {
    let n = 0
    const { bag } = kur(async () => (n++, true))
    await Promise.all([tur(bag, an), tur(bag, an)])
    await tur(bag, new Date(+an + 300_000))
    expect(n).toBe(1)
  })
  it('ulaşmayan bildirim sonraki turda yeniden denenir', async () => {
    let n = 0
    const { bag } = kur(async () => { if (n++ === 0) throw new Error('ağ'); return true })
    expect([await tur(bag, an), await tur(bag, an), await tur(bag, an)]).toEqual([0, 1, 0])
  })
  it('kayıtlı cihaz yoksa veri okunmaz', async () => {
    const { bag, okuma } = kur(async () => true, [])
    expect([await tur(bag, an), okuma()]).toEqual([0, 0])
  })
})
