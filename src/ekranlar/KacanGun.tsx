import { useState } from 'react'
import { useKayitlar } from '../veri/kayit'
import { eksikKonular, ilkBosHaftaSonu, kacanGunler, kaydir } from '../veri/ilerleme'
import { gunAy, kisaTarih } from '../veri/takvim'
import { gunYolu } from '../yol'
import { GeriAl, Tasi, useDuzenle, type Taslak } from './Duzenle'
import { gunKisa, useOrtam } from './ortak'

type Secim = 'tasi' | 'haftasonu' | 'kaydir' | 'atla'

/** Yapılmadan geçen ders için ne yapılacağını sorar. Onaylanmadan plan değişmez. */
export function KacanGun() {
  const { icerik, tarih } = useOrtam()
  const k = useKayitlar()
  const { uygula, uyari } = useDuzenle()
  const [secim, setSecim] = useState<Secim>()
  const [son, setSon] = useState('')
  const hepsi = kacanGunler(icerik, k, tarih)
  const gun = hepsi[0]
  const bitti = (a: string) => {
    setSon(a)
    setSecim(undefined)
  }
  if (!gun) return son ? <div className="kaydedildi"><p role="status">Plan güncellendi.</p><GeriAl anahtar={son} /></div> : null

  const ad = `${gunAy(gun.tarih)} ${gunKisa(icerik, gun)}`
  const bos = ilkBosHaftaSonu(icerik, gun, tarih)
  const kayan = kaydir(icerik, k, gun, tarih)
  const taslak: Taslak | undefined =
    secim === 'haftasonu' && bos
      ? { gun: { [gun.id]: bos }, yazi: `${ad} → ${gunAy(bos)}` }
      : secim === 'kaydir' && kayan
        ? { gun: kayan, yazi: `${ad} için sonraki dersler kaydırıldı` }
        : secim === 'atla'
          ? { atla: { [gun.id]: true }, yazi: `${ad} atlandı` }
          : undefined
  const uyar = taslak && uyari(taslak)
  const sec = (s: Secim) => ({ 'aria-pressed': secim === s, className: 'ikincil', onClick: () => setSecim(secim === s ? undefined : s) })

  return (
    <section className="kacan" aria-labelledby="kacan">
      <h2 id="kacan">{kisaTarih(gun.tarih)} dersi tamamlanmadı</h2>
      <p>
        {gunKisa(icerik, gun)}, eksik: {eksikKonular(gun, k).map((x) => `${x.kod} ${x.baslik}`).join(', ')}.{' '}
        <a href={gunYolu(gun.id)}>Yapıldıysa işaretle</a>
        {hepsi.length > 1 && <><br />Bundan sonra {hepsi.length - 1} gün daha sorulacak.</>}
      </p>
      <div className="dugmeler">
        {bos && <button {...sec('haftasonu')}>{kisaTarih(bos)} gününe ekle</button>}
        <button {...sec('tasi')}>Başka güne taşı</button>
        {kayan && <button {...sec('kaydir')}>Sonraki günleri kaydır</button>}
        <button {...sec('atla')}>Atla</button>
      </div>
      {secim === 'tasi' && <Tasi key={gun.id} gun={gun} bitti={bitti} />}
      {secim === 'kaydir' && kayan && (
        <ul>
          {Object.entries(kayan).map(([id, t]) => {
            const g = icerik.gunler.find((x) => x.id === id)!
            return <li key={id}>{gunKisa(icerik, g)} ({g.konular.map((x) => x.kod).join(', ')}): {kisaTarih(g.tarih)} → {kisaTarih(t)}</li>
          })}
        </ul>
      )}
      {secim === 'atla' && <p>Bu gün yapılmadan geçilecek. Eksik konular ilerlemede eksik görünmeye devam eder.</p>}
      {secim === 'haftasonu' && bos && <p>Ders {kisaTarih(bos)} gününe taşınacak, diğer günler değişmeyecek.</p>}
      {uyar && <p className="uyari">{uyar}</p>}
      {taslak && <button onClick={() => bitti(uygula(taslak))}>Onayla</button>}
    </section>
  )
}
