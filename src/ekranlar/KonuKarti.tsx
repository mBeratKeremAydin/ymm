import type { Gun, GunKonu, Konu } from '../veri/icerik'
import { gunAy, saatYaz } from '../veri/takvim'
import { dosyaYolu } from '../yol'

const BOLUM = { tam: '', ilk: 'İlk bölüm', devam: 'Devamı', tekrar: '', kamp: '' }

function Liste({ baslik, satirlar }: { baslik: string; satirlar: string[] }) {
  if (!satirlar.length) return null
  return (
    <>
      <h4>{baslik}</h4>
      <ul>
        {satirlar.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </>
  )
}

export function KonuKarti({ gun, sira, konu, acik }: { gun: Gun; sira: GunKonu; konu?: Konu; acik: boolean }) {
  const o = konu?.on_bilgi
  const kaynaklar = gun.kaynaklar.filter((k) => k.konu === sira.kod && (k.gun ?? gun.id) === sira.kaynak)
  const ek = [
    BOLUM[sira.bolum],
    sira.net_saat ? saatYaz(sira.net_saat) : '',
    sira.diger_gun?.length ? `${sira.bolum === 'devam' ? 'başı' : 'devamı'} ${sira.diger_gun.map(gunAy).join(', ')}` : '',
  ].filter(Boolean)
  return (
    <details className="konu" id={`konu-${sira.kod}`} open={acik}>
      <summary>
        <span className="kod">{sira.kod}</span>
        <span>
          <strong>{sira.baslik}</strong>
          {ek.length > 0 && <small>{ek.join(' · ')}</small>}
        </span>
      </summary>
      {konu && o && (
        <div className="konu-ic">
          <p>{o.ozet}</p>
          <p className="soluk">
            {konu.alt_konular.join(' · ')}
            <br />
            Mevzuat: {konu.mevzuat}
            <br />
            Çıkmış soru: {konu.istatistik.soru}, 2022’den bu yana {konu.istatistik.soru_2022_sonrasi}
          </p>
          <Liste baslik="Temel kurallar" satirlar={o.temel_kurallar} />
          <Liste baslik="Yeni kurallar" satirlar={o.yeni_kurallar} />
          <Liste baslik="2026 tutarları" satirlar={o.tutarlar_2026} />
          <Liste baslik="Formüller" satirlar={o.formuller} />
          <Liste baslik="Örnekler" satirlar={o.ornekler} />
          {kaynaklar.length > 0 && (
            <>
              <h4>Bugünkü kaynaklar</h4>
              <ul className="baglar">
                {kaynaklar.map((k) => (
                  <li key={`${k.dosya}-${k.sayfa}-${k.ad}`}>
                    <a href={dosyaYolu(sira.kaynak!, k.dosya, k.sayfa, gun.id)}>
                      {k.ad} <small>dosya {k.dosya}, sayfa {k.sayfa}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </details>
  )
}
