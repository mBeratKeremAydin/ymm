// Ders programı dışındaki önemli tarihler. Günü gelince Bugün ekranında ve bildirimde görünür, yapıldı denince susar.
import { yapildi } from './adim'
import type { Kayitlar } from './kayitTemel'
import { gunAy, gunFarki } from './takvim'

type Rol = 'calisan' | 'takipci'
export interface OnemliTarih {
  id: string
  ad: string
  aciklama: string
  bas: string
  /** Son günü olan işlerde kalan gün yazılır. */
  son?: string
  bitis: string
  bildir: string[]
  roller: Rol[]
}

export const TARIHLER: OnemliTarih[] = [
  {
    id: 'basvuru', ad: 'Nisan sınavı başvurusu', aciklama: 'İlk kez girecekler için dosya başvurusu yapılacak.',
    bas: '2027-01-18', son: '2027-02-10', bitis: '2027-02-10', bildir: ['2027-01-18', '2027-02-01', '2027-02-08', '2027-02-10'], roller: ['calisan', 'takipci'],
  },
  {
    id: 'tutarlar', ad: '2027 tutarları', aciklama: 'Ders içeriğindeki tutarlar 2026’ya ait. Yeni tutarlar açıklandıysa içerik güncellenecek.',
    bas: '2027-01-04', bitis: '2027-02-28', bildir: ['2027-01-04', '2027-01-11'], roller: ['takipci'],
  },
]

export const tarihAnahtari = (t: OnemliTarih) => `tarih:${t.id}`
export const tarihAraligi = (t: OnemliTarih) => (t.son ? `${gunAy(t.bas)} – ${gunAy(t.son)}` : gunAy(t.bas))
export function kalanYazisi(t: OnemliTarih, bugun: string) {
  if (!t.son) return ''
  const n = gunFarki(bugun, t.son)
  return n === 0 ? 'Bugün son gün.' : `Son gün ${gunAy(t.son)}, ${n} gün kaldı.`
}
export const acikTarihler = (k: Kayitlar, rol: Rol, bugun: string) =>
  TARIHLER.filter((t) => t.roller.includes(rol) && bugun >= t.bas && bugun <= t.bitis && !yapildi(k, tarihAnahtari(t)))
