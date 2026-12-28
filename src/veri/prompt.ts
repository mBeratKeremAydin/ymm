// Taşınan ya da değişen günün Gemini metinlerinde tarih, saat, ders ve konu satırlarını günceller.
import type { Gun, GunKonu } from './icerik'
import { gunAdi, gunAy } from './takvim'

const saat = (n: number) => `${String(n).replace('.', ',')} saat`
const noktali = (t: string) => `${t.split('-').reverse().join('.')} ${gunAdi(t)}`

function konuSatiri(k: GunKonu) {
  const gunler = (k.diger_gun ?? []).map(gunAy).join(', ')
  const bolum = k.bolum === 'tam' ? 'konunun tamamı' : k.bolum === 'ilk' ? `ilk bölüm${gunler && `; devamı ${gunler}`}` : k.bolum === 'devam' ? `devamı${gunler && `; başı ${gunler}`}` : ''
  const ek = [k.net_saat ? saat(k.net_saat) : '', bolum].filter(Boolean).join(', ')
  return `- ${k.kod} ${k.baslik}${ek && ` (${ek})`}`
}

const degistir = (m: string, ara: RegExp, yeni: string) => m.replace(ara, () => yeni)

export function promptUyarla(g: Gun): Gun {
  if (!g.gun_sonu_promptu) return g
  if (!g.konular.length) return { ...g, gun_basi_promptu: undefined, gun_sonu_promptu: undefined }
  const net = g.konular.reduce((a, k) => a + (k.net_saat ?? 0), 0)
  let bas = g.gun_basi_promptu
  if (bas) {
    bas = degistir(bas, /^TARİH: .*$/m, `TARİH: ${noktali(g.tarih)}`)
    bas = degistir(bas, /^DERS: .*$/m, `DERS: ${g.ders_adi}`)
    bas = degistir(bas, /^SAAT: .*$/m, `SAAT: ${`${g.saat!.bas}-${g.saat!.bit}`.replaceAll(':', '.')}` + (net ? `, net çalışma ${saat(net)}` : ''))
    bas = degistir(bas, /^KONULAR\n(?:- .*\n)+/m, `KONULAR\n${g.konular.map(konuSatiri).join('\n')}\n`)
    const ek = (g.ek_dosyalar ?? []).map(({ gun, dosyalar }) => {
      const kod = g.konular.filter((k) => k.kaynak === gun).map((k) => k.kod).join(', ')
      return `${kod} için başka günün paketinden: ${dosyalar.map((d) => d.ad).join(', ')} (adı ${gun} ile başlayan dosyalar, yukarıdaki sırayla kullan)\n`
    })
    if (ek.length) bas = degistir(bas, /\n\nÖNCE BAŞLIKLARI ÇIKAR\n/, `\n${ek.join('')}\nÖNCE BAŞLIKLARI ÇIKAR\n`)
  }
  let son = g.gun_sonu_promptu
  son = degistir(son, /^TARİH: .*$/m, `TARİH: ${noktali(g.tarih)}`)
  son = degistir(son, /^DERS: .*$/m, `DERS: ${g.ders_adi}`)
  son = degistir(son, /^KONULAR: .*$/m, `KONULAR: ${g.konular.map((k) => `${k.kod} ${k.baslik}`).join('; ')}`)
  son = degistir(son, /^DOSYA ADI: [\d-]+/m, `DOSYA ADI: ${g.tarih}`)
  son = degistir(son, /^#RAPOR \| .*$/m, `#RAPOR | ${g.tarih} | ${g.ders.join(', ')}`)
  return { ...g, gun_basi_promptu: bas, gun_sonu_promptu: son }
}
