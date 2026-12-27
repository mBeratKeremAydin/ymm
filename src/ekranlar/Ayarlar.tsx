import { SURUM } from '../ayar'
import { kayitYaz, useKayitlar } from '../veri/kayit'
import { genelSaat, saatYazisi } from '../veri/plan'
import { SaatSec } from './Duzenle'
import { Internetsiz, Yedek } from './Internetsiz'
import { Bildirimler, CihazaKur } from './Kurulum'
import { OnemliTarihler } from './Tarihler'
import { useOrtam } from './ortak'

export function Ayarlar({ cik }: { cik: () => void }) {
  const { uye } = useOrtam()
  const genel = genelSaat(useKayitlar())
  return (
    <div className="dar">
      <h1>Ayarlar</h1>
      <CihazaKur />
      <section aria-labelledby="saat">
        <h2 id="saat">Ders saati</h2>
        <p>Bütün günler için geçerli. Tek günün saati o günün içinden değişir.</p>
        <SaatSec key={saatYazisi(genel)} saat={genel} dugme="Ders saatini kaydet" kaydet={(s) => kayitYaz('ayar:saat', { ...s })} />
      </section>
      <Bildirimler />
      <OnemliTarihler />
      <Internetsiz />
      <Yedek />
      <section aria-labelledby="hesap">
        <h2 id="hesap">Hesap</h2>
        <p>{uye.ad} olarak girdin.</p>
        <button className="ikincil" onClick={cik}>Çıkış yap</button>
      </section>
      <footer>Sürüm {SURUM}</footer>
    </div>
  )
}
