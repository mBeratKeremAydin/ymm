import { useEffect } from 'react'
import { gunAy, neZaman, uzunTarih } from '../veri/takvim'
import { gunYolu } from '../yol'
import { GunBandi } from './Bugun'
import { Duzenle } from './Duzenle'
import { GunIcerigi } from './GunIcerigi'
import { useOrtam } from './ortak'

export function GunSayfasi({ hedef, konu }: { hedef: string; konu?: string }) {
  // Aramadan gelen konu açık ve ekranda olur.
  useEffect(() => {
    if (konu) document.getElementById(`konu-${konu}`)?.scrollIntoView()
  }, [konu])
  const { icerik, tarih } = useOrtam()
  const gunler = icerik.gunler.filter((g) => g.tur !== 'tatil')
  const sira = gunler.findIndex((g) => g.id === hedef)
  const gun = gunler[sira]
  if (!gun) return <p role="alert">Bu tarihte bir gün yok. <a href="#/plan">Plana dön</a></p>
  const once = gunler[sira - 1]
  const sonra = gunler[sira + 1]
  return (
    <>
      <nav className="gun-gez" aria-label="Günler arası">
        {once ? <a href={gunYolu(once.id)}>← Önceki gün</a> : <span />}
        {sonra ? <a href={gunYolu(sonra.id)}>Sonraki gün →</a> : <span />}
      </nav>
      <GunBandi gun={gun} ust={`${uzunTarih(gun.tarih)} · ${neZaman(gun.tarih, tarih)}`} />
      {gun.tarih !== gun.id && <p className="tasindi">Bu gün planda {gunAy(gun.id)} tarihindeydi. Dosya adlarında ve PDF’lerde eski tarih yazar.</p>}
      {gun.atlandi && <p className="tasindi">Bu gün atlandı. Plan sayfasındaki “Değişiklikler” bölümünden geri alınabilir.</p>}
      <Duzenle gun={gun} />
      <GunIcerigi gun={gun} acikKonu={konu} />
    </>
  )
}
