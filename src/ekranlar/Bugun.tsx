import type { ReactNode } from 'react'
import type { Gun } from '../veri/icerik'
import { useKayitlar } from '../veri/kayit'
import { durumBul, kapsar, kisaTarih, neZaman, uzunTarih } from '../veri/takvim'
import { gunYolu } from '../yol'
import { raporlar } from '../veri/rapor'
import { saatYazisi } from '../veri/plan'
import { Duzenle } from './Duzenle'
import { KacanGun } from './KacanGun'
import { TarihUyarisi } from './Tarihler'
import { Sayac } from './Sayac'
import { GunIcerigi } from './GunIcerigi'
import { gunBasligi, gunIsareti, gunRengi, TUR_ADI, useOrtam } from './ortak'

export function GunBandi({ gun, ust, children }: { gun: Gun; ust: string; children?: ReactNode }) {
  const { icerik } = useOrtam()
  return (
    <div className="bant" style={{ background: gunRengi(icerik, gun) }}>
      <p>{ust}</p>
      <h1>{gunBasligi(icerik, gun)}</h1>
      {gun.baslik && <p>{gun.baslik}</p>}
      {(gun.tur === 'konu' || gun.tur === 'kamp') && <p>{saatYazisi(gun.saat!)}{gun.tur === 'kamp' && ` · Kamp, ${gun.tur_no}. tur`}</p>}
      {children}
    </div>
  )
}

export function Bugun() {
  const { icerik, tarih } = useOrtam()
  const { bugun, ayrica, siradaki, sinavaKalan } = durumBul(icerik, tarih)
  const calisma = bugun && bugun.tur !== 'tatil'
  const sonraki = icerik.gunler.filter((g) => g.tarih > tarih && !kapsar(g, tarih)).slice(0, 4)

  return (
    <>
      <div className="tarih">
        <span>{uzunTarih(tarih)}</span>
        {sinavaKalan > 0 && <span>Sınava <strong>{sinavaKalan}</strong> gün</span>}
      </div>
      <TarihUyarisi />
      <KacanGun />
      {calisma ? (
        <>
          <GunBandi gun={bugun} ust={bugun.tur === 'haftasonu' ? 'Bu hafta sonu, isteğe bağlı' : 'Bugün'} />
          <Sayac />
          <Duzenle gun={bugun} />
          {ayrica.length > 0 && (
            <section aria-labelledby="ayrica">
              <h2 id="ayrica">Bugün ayrıca</h2>
              <GunListesi gunler={ayrica} />
            </section>
          )}
          <GunIcerigi gun={bugun} />
        </>
      ) : (
        <>
          <p className="bilgi">
            {bugun ? `${bugun.etiket}.` : tarih > icerik.program.bitis ? 'Program tamamlandı. Sınavda başarılar.' : 'Bugün çalışma yok.'}
          </p>
          <Sayac />
          {siradaki && (
            <GunBandi gun={siradaki} ust={`${neZaman(siradaki.tarih, tarih)}, ${kisaTarih(siradaki.tarih)}`}>
              <ul>
                {siradaki.konular.map((k) => (
                  <li key={k.kod}>{k.kod} {k.baslik}</li>
                ))}
              </ul>
              <a className="dugme" href={gunYolu(siradaki.id)}>Güne bak</a>
            </GunBandi>
          )}
        </>
      )}
      {sonraki.length > 0 && (
        <section aria-labelledby="sonraki">
          <h2 id="sonraki">Sonraki günler</h2>
          <GunListesi gunler={sonraki} />
        </section>
      )}
    </>
  )
}

export function GunListesi({ gunler }: { gunler: Gun[] }) {
  const { icerik, tarih } = useOrtam()
  const kayitlar = useKayitlar()
  return (
    <ul className="gunler">
      {gunler.map((g) => {
        const isaret = gunIsareti(g, kayitlar, tarih)
        const ic = (
          <>
            <i style={{ background: g.tur === 'tatil' ? 'var(--cizgi)' : gunRengi(icerik, g) }} />
            <span>
              <small>{kapsar(g, tarih) ? 'Bugün, ' : ''}{kisaTarih(g.tarih)}{g.tur !== 'konu' && g.tur !== 'tatil' && ` · ${TUR_ADI[g.tur]}`}</small>
              <strong>{g.tur === 'haftasonu' ? gunBasligi(icerik, g).replace('Genel tekrar: ', '') : gunBasligi(icerik, g)}</strong>
              {g.tur === 'konu' && <span>{g.konular.map((k) => `${k.kod} ${k.baslik}`).join(', ')}</span>}
              {g.baslik && <span>{g.baslik}</span>}
            </span>
            {isaret && <em className="hal">{isaret.isaret} {isaret.ad}{raporlar(kayitlar, g.id).length > 0 && ', rapor var'}</em>}
          </>
        )
        return (
          <li key={g.id} data-tarih={g.tarih} className={kapsar(g, tarih) ? 'simdi' : (g.bitis ?? g.tarih) < tarih ? 'gecti' : ''}>
            {g.tur === 'tatil' ? <div>{ic}</div> : <a href={gunYolu(g.id)}>{ic}</a>}
          </li>
        )
      })}
    </ul>
  )
}
