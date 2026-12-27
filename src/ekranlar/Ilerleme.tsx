import { useKayitlar } from '../veri/kayit'
import { ilerleme } from '../veri/ilerleme'
import { sonYediGun, sureler, sureTarihi, sureYaz, toplamMs } from '../veri/sure'
import { bugunTarih, gunEkle, kisaTarih } from '../veri/takvim'
import { useOrtam } from './ortak'
import { useSimdi } from './Sayac'

const yuzde = (b: number, t: number) => (t ? Math.floor((b / t) * 100) : 0)

function Olcum({ ad, biten, toplam, birim, renk }: { ad: string; biten: number; toplam: number; birim: string; renk?: string }) {
  return (
    <li>
      <div><strong>{ad}</strong><span>{biten}/{toplam} {birim}, %{yuzde(biten, toplam)}</span></div>
      <progress value={biten} max={toplam || 1} aria-label={ad} style={renk ? { ['--renk' as string]: renk } : undefined} />
    </li>
  )
}

export function Ilerleme() {
  const { icerik, tarih } = useOrtam()
  const k = useKayitlar()
  const simdi = useSimdi()
  const i = ilerleme(icerik, k, tarih)
  // Açık unutulmuş sayaç toplamı şişirmesin.
  const hepsi = sureler(k).filter((s) => s.bit !== undefined || (sureTarihi(s) === bugunTarih(new Date(simdi)) && simdi - s.bas < 6 * 3_600_000))
  const pazartesi = gunEkle(tarih, -((new Date(`${tarih}T00:00:00Z`).getUTCDay() + 6) % 7))
  return (
    <>
      <h1>İlerleme</h1>
      <section aria-labelledby="konu-ilerleme">
        <h2 id="konu-ilerleme">Konular</h2>
        {i.planlanan.toplam > 0 && <p>Bugüne kadar planlanan {i.planlanan.toplam} konudan {i.planlanan.biten} tanesi bitti.</p>}
        <ul className="olcum">
          <Olcum ad="Bütün dersler" {...i.konu} birim="konu" />
          {i.dersler.map((d) => (
            <Olcum key={d.ders} ad={icerik.program.dersler[d.ders]?.ad ?? d.ders} biten={d.biten} toplam={d.toplam} birim="konu" renk={icerik.program.dersler[d.ders]?.renk} />
          ))}
          <Olcum ad="Hafta tekrarı (isteğe bağlı)" {...i.tekrar} birim="hafta" />
          <Olcum ad="Kamp" {...i.kamp} birim="gün" />
        </ul>
        {i.atlanan > 0 && <p>Atlanan gün: {i.atlanan}</p>}
      </section>
      <section aria-labelledby="sure-ilerleme">
        <h2 id="sure-ilerleme">Çalışma süresi</h2>
        <p>
          Toplam <strong>{sureYaz(toplamMs(hepsi, simdi))}</strong>, bu hafta <strong>{sureYaz(toplamMs(hepsi.filter((s) => sureTarihi(s) >= pazartesi), simdi))}</strong>
        </p>
        <h3>Son 7 gün</h3>
        <ul className="olcum">
          {sonYediGun(hepsi, tarih, simdi).map((g) => (
            <li key={g.tarih}><div><span>{kisaTarih(g.tarih)}</span><span>{g.ms ? sureYaz(g.ms) : '–'}</span></div></li>
          ))}
        </ul>
      </section>
    </>
  )
}
