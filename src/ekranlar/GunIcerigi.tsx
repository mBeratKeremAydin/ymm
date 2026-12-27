import { Fragment, useEffect, useId, useState, type ReactNode } from 'react'
import type { Gun } from '../veri/icerik'
import { dosyalariVer, gunuHazirla, paketler, paylasilir } from '../veri/paket'
import { gunAy, saatYaz, soruAdi } from '../veri/takvim'
import { dosyaYolu } from '../yol'
import { KonuKarti } from './KonuKarti'
import { Kopyala, useOrtam } from './ortak'
import { GunRaporlari, RaporYukle } from './Rapor'
import { Notlar, TekrarSorusu, Yapilacaklar } from './Takip'

const mb = (b: number) => (b < 100_000 ? '0,1' : (b / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })) + ' MB'

function Dosyalar({ gun }: { gun: Gun }) {
  const [ilerleme, setIlerleme] = useState<number>()
  const [hazir, setHazir] = useState<File[]>()
  const [hata, setHata] = useState('')
  useEffect(() => { setHazir(undefined); setIlerleme(undefined); setHata('') }, [gun])

  async function hazirla() {
    setHata('')
    setIlerleme(0)
    try {
      const d = await gunuHazirla(gun, setIlerleme)
      // Paylaşım penceresi taze bir dokunuş ister, bu yüzden telefonda ikinci düğme çıkar.
      if (paylasilir(d)) setHazir(d)
      else await dosyalariVer(d)
    } catch {
      setHata('Dosyalar indirilemedi. İnternet bağlantını kontrol edip yeniden dene.')
    }
    setIlerleme(undefined)
  }

  const hepsi = paketler(gun)
  const adet = hepsi.reduce((a, p) => a + p.dosyalar.length, 0)
  const toplam = hepsi.reduce((a, p) => a + p.dosyalar.reduce((b, d) => b + d.boyut, 0), 0)
  return (
    <section aria-labelledby="dosyalar">
      <h2 id="dosyalar">Günün dosyaları</h2>
      {hepsi.map((p) => (
        <Fragment key={p.gun}>
          {p.gun !== gun.id && (
            <h3>{gun.konular.filter((k) => k.kaynak === p.gun).map((k) => k.kod).join(', ')} için {gunAy(p.gun)} paketinden</h3>
          )}
          <ul className="baglar dosyalar">
            {p.dosyalar.map((d) => (
              <li key={d.no}>
                <a href={dosyaYolu(p.gun, d.no, 1, gun.id)}>
                  <span>{d.no}. {d.ad}</span> <small>{d.sayfa} sayfa, {mb(d.boyut)}</small>
                </a>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
      {hazir ? (
        <button onClick={() => dosyalariVer(hazir).catch(() => setHata('Dosyalar paylaşılamadı. Dosyaları tek tek açıp paylaşabilirsin.'))}>Dosyaları paylaş</button>
      ) : (
        <button disabled={ilerleme !== undefined} onClick={() => void hazirla()}>
          {ilerleme === undefined ? `Günün dosyalarını indir (${mb(toplam)})` : `İndiriliyor, ${ilerleme}/${adet}`}
        </button>
      )}
      {hata && <p role="alert">{hata}</p>}
    </section>
  )
}

function Sorular({ gun }: { gun: Gun }) {
  const { icerik } = useOrtam()
  if (!gun.sorular.length && !gun.kurs_sorulari.length) return null
  const gruplar = gun.konular
    .map((k) => ({ k, s: gun.sorular.filter((s) => s.konu === k.kod && (s.gun ?? gun.id) === k.kaynak), h: gun.kurs_sorulari.filter((s) => s.konu === k.kod && (s.gun ?? gun.id) === k.kaynak) }))
    .filter((g) => g.s.length + g.h.length > 0)
  return (
    <section aria-labelledby="sorular">
      <h2 id="sorular">Çıkmış sorular <span className="soluk">({gun.sorular.length + gun.kurs_sorulari.length})</span></h2>
      {gruplar.map(({ k, s, h }) => (
        <details key={`${k.kaynak}${k.kod}`} className="soru-grubu">
          <summary>
            <span className="kod">{k.kod}</span>
            <span><strong>{k.baslik}</strong><small>{s.length + h.length} soru</small></span>
          </summary>
          <ul className="soru-bag">
            {s.map((x) => (
              <li key={x.id}>
                <a href={dosyaYolu(k.kaynak!, x.dosya, x.sayfa, gun.id)}>
                  {soruAdi(x.id)}
                  {!gun.ders.includes(x.id[0]!) && ` (${icerik.program.dersler[x.id[0]!]?.kisa ?? ''})`}
                </a>
              </li>
            ))}
            {h.map((x) => (
              <li key={`k${x.no}`}>
                <a href={dosyaYolu(k.kaynak!, x.dosya, x.sayfa, gun.id)}>Kurs sorusu {x.no}</a>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}

function Prompt({ baslik, metin, dugme, children }: { baslik: string; metin: string; dugme: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{baslik}</h2>
      <p>{children}</p>
      <Kopyala metin={metin}>{dugme}</Kopyala>
      <details className="prompt">
        <summary>Metni gör</summary>
        <pre>{metin}</pre>
      </details>
    </section>
  )
}

export function GunIcerigi({ gun }: { gun: Gun }) {
  const { icerik } = useOrtam()
  if (gun.tur === 'tatil') return <p>Bu gün için çalışma yok.</p>
  if (!gun.konular.length) return <Notlar gun={gun} />
  const saat = gun.konular.reduce((a, k) => a + (k.net_saat ?? 0), 0)
  return (
    <>
      {gun.tur === 'haftasonu' && <TekrarSorusu gun={gun} />}
      <GunRaporlari gun={gun} />
      <div className="gun-duzen">
        {gun.gun_basi_promptu && (
          <Prompt baslik="Derse başlarken" metin={gun.gun_basi_promptu} dugme="Gün başı promptunu kopyala">
            Gemini’de yeni bir sohbet aç, günün dosyalarını ekle ve bu metni yapıştır.
          </Prompt>
        )}
        <Yapilacaklar gun={gun} />
      </div>
      <div className="gun-duzen">
        <section aria-labelledby="konular">
          <h2 id="konular">
            {gun.tur === 'haftasonu' ? 'Haftanın konuları' : 'Konular'} {saat > 0 && <span className="soluk">({saatYaz(saat)})</span>}
          </h2>
          {gun.bos_saat && <p>Bugün {saatYaz(gun.bos_saat)} boş, eksik kalan bir konuya ayrılabilir.</p>}
          {gun.konular.map((k, i) => (
            <KonuKarti key={`${gun.id}-${k.kaynak}-${k.kod}`} gun={gun} sira={k} konu={icerik.konular[k.kod]} acik={i === 0 && gun.konular.length < 4} />
          ))}
        </section>
        <div>
          <Dosyalar gun={gun} />
          <Sorular gun={gun} />
          {gun.gun_sonu_promptu && (
            <Prompt baslik="Gün sonu raporu" metin={gun.gun_sonu_promptu} dugme="Gün sonu promptunu kopyala">
              Ders bitince bu metni aynı Gemini sohbetine yapıştır. Gemini raporu PDF olarak verir, onu aşağıdan bu güne yükle.
            </Prompt>
          )}
          {gun.gun_sonu_promptu && <RaporYukle key={gun.id} gun={gun} />}
          <Notlar gun={gun} />
        </div>
      </div>
    </>
  )
}
