import { yapildi } from '../veri/adim'
import { kayitYaz, useKayitlar } from '../veri/kayit'
import { acikTarihler, kalanYazisi, tarihAnahtari, tarihAraligi, TARIHLER } from '../veri/tarihler'
import { useOrtam } from './ortak'

/** Günü gelen iş, yapıldı denene kadar Bugün ekranında durur. */
export function TarihUyarisi() {
  const { tarih, uye } = useOrtam()
  return acikTarihler(useKayitlar(), uye.rol, tarih).map((t) => (
    <section key={t.id} className="kacan" aria-label={t.ad}>
      <h2>{t.ad}</h2>
      <p>{t.aciklama} <strong>{kalanYazisi(t, tarih)}</strong></p>
      <div className="dugmeler">
        <button onClick={() => kayitYaz(tarihAnahtari(t), { t: true })}>Yapıldı</button>
      </div>
    </section>
  ))
}

/** Yanlışlıkla yapıldı denirse buradan geri alınır. */
export function OnemliTarihler() {
  const { uye } = useOrtam()
  const k = useKayitlar()
  return (
    <section aria-labelledby="tarihler">
      <h2 id="tarihler">Önemli tarihler</h2>
      <ul className="adimlar">
        {TARIHLER.filter((t) => t.roller.includes(uye.rol)).map((t) => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={yapildi(k, tarihAnahtari(t))} onChange={(e) => kayitYaz(tarihAnahtari(t), { t: e.target.checked })} />
              <span>{t.ad}<small>{tarihAraligi(t)}</small></span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
