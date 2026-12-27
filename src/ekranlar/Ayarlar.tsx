import { SURUM } from '../ayar'
import { Bildirimler, CihazaKur } from './Kurulum'
import { useOrtam } from './ortak'

export function Ayarlar({ cik }: { cik: () => void }) {
  const { uye } = useOrtam()
  return (
    <div className="dar">
      <h1>Ayarlar</h1>
      <CihazaKur />
      <Bildirimler />
      <section aria-labelledby="hesap">
        <h2 id="hesap">Hesap</h2>
        <p>{uye.ad} olarak girdin.</p>
        <button className="ikincil" onClick={cik}>Çıkış yap</button>
      </section>
      <footer>Sürüm {SURUM}</footer>
    </div>
  )
}
