// Testler için uydurma içerik. Gerçek ders içeriği depoya girmez.
export interface SahteIcerik {
  gun: Record<string, unknown>[]
  konu: Record<string, unknown>[]
  genel: Record<string, unknown>
  ara?: { id: string; tur: string; ders: string; konular: string[]; yil: number | null; baslik: string; parca: string; hedef: object | null }[]
  pdf?: (yol: string) => Buffer
}

export function ornekPdf(sayfa: number): Buffer {
  const n: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '']
  const cocuk: string[] = []
  for (let i = 1; i <= sayfa; i++) {
    const akis = `BT /F1 60 Tf 100 600 Td (Sayfa ${i}) Tj ET`
    cocuk.push(`${n.length + 1} 0 R`)
    n.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${n.length + 2} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`,
      `<< /Length ${akis.length} >>\nstream\n${akis}\nendstream`,
    )
  }
  n[1] = `<< /Type /Pages /Kids [${cocuk.join(' ')}] /Count ${sayfa} >>`
  let s = '%PDF-1.4\n'
  const yer = n.map((o, i) => {
    const y = s.length
    s += `${i + 1} 0 obj\n${o}\nendobj\n`
    return y
  })
  const x = s.length
  s += `xref\n0 ${n.length + 1}\n0000000000 65535 f \n${yer.map((y) => `${String(y).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${n.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`
  return Buffer.from(s)
}

const boy = ornekPdf(3).length
const dosyalar = [
  { no: 1, ad: 'Ön Bilgi', sayfa: 3, boyut: boy },
  { no: 4, ad: 'Sorular', sayfa: 3, boyut: boy },
]
const gun = (tarih: string, ek: object = {}) => ({
  tarih, gun: '', tur: 'konu', etiket: tarih, ders: ['A'], ders_adi: 'Birinci Ders',
  konular: [{ kod: 'A1', baslik: 'İlk konu', bolum: 'tam', net_saat: 3 }, { kod: 'A2', baslik: 'İkinci konu', bolum: 'ilk', net_saat: 1.5, diger_gun: ['2026-12-29'] }],
  dosyalar,
  kaynaklar: [{ konu: 'A1', tur: 'not', ad: 'Birinci kaynak', kaynak: 'X', aralik: '1', dosya: 1, sayfa: 2 }],
  sorular: [{ id: 'A2026-1#2', konu: 'A1', dosya: 4, sayfa: 3 }, { id: 'B2025-2#1.a', konu: 'A2', dosya: 4, sayfa: 1 }],
  kurs_sorulari: [{ no: '6', konu: 'A2', dosya: 4, sayfa: 2 }],
  gun_basi_promptu: `Başlangıç ${tarih}`,
  gun_sonu_promptu: `Rapor isteği ${tarih}`,
  ...ek,
})

export function ornekIcerik(surum = 'bir'): SahteIcerik {
  return {
    gun: [
      gun('2026-12-28'),
      gun('2026-12-29'),
      { tarih: '2027-01-01', gun: 'Cuma', tur: 'tatil', etiket: 'Yılbaşı tatili' },
      gun('2027-01-02', { tur: 'haftasonu', bitis: '2027-01-03', gun_basi_promptu: undefined, gun_sonu_promptu: undefined }),
      gun('2027-01-04', { ders: ['B'], ders_adi: 'İkinci Ders' }),
      gun('2027-04-09', { tur: 'kamp', baslik: 'Son bakış', tur_no: 2, ders: ['A', 'B'] }),
    ],
    konu: ['A1', 'A2'].map((kod) => ({
      kod, ders: 'A', baslik: kod, alt_konular: ['alt başlık'], mevzuat: 'Madde 1',
      on_bilgi: { ozet: `${kod} özeti`, temel_kurallar: ['Kural bir'], tutarlar_2026: ['100 TL'], yeni_kurallar: [], formuller: ['a = b'], ornekler: [] },
      istatistik: { soru: 5, soru_2022_sonrasi: 2, sinavlar: [] }, gunler: [],
    })),
    genel: {
      program: { dersler: { A: { ad: 'Birinci Ders', kisa: 'Birinci', renk: '#1f5f8b' }, B: { ad: 'İkinci Ders', kisa: 'İkinci', renk: '#7a3e9d' } }, sinav: '', baslangic: '2026-12-28', bitis: '2027-04-09' },
      surum: { ozet: surum },
    },
  }
}
