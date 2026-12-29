import { Fragment, useEffect, useId, useState, type ReactNode } from 'react'
import { platform } from '../veri/cihaz'
import type { Gun } from '../veri/icerik'
import { haftaPromptu, haftaTopla, raporAdi } from '../veri/hafta'
import { useKayitlar } from '../veri/kayit'
import { dosyaGruplari, dosyalariKaydet, dosyalariVer, gunuHazirla, paketler, paylasilir, type EkRapor } from '../veri/paket'
import { hataYazisi } from '../veri/oturum'
import { kursSoruId, soruDurumu } from '../veri/soru'
import { gunAy, saatYaz, soruAdi } from '../veri/takvim'
import { dosyaYolu, raporYolu } from '../yol'
import { HaftaOzeti, KampZorluklari } from './Hafta'
import { SoruIsareti } from './SoruIsareti'
import { KonuKarti } from './KonuKarti'
import { Kopyala, mb, useOrtam } from './ortak'
import { GunRaporlari, RaporYukle } from './Rapor'
import { Notlar, TekrarSorusu, Yapilacaklar } from './Takip'

function Dosyalar({ gun, raporlar = [] }: { gun: Gun; raporlar?: (EkRapor & { boyut: number })[] }) {
  const [ilerleme, setIlerleme] = useState<number>()
  const [hazir, setHazir] = useState<File[]>()
  const [kaydedildi, setKaydedildi] = useState(false)
  const [hata, setHata] = useState('')
  const kimlik = raporlar.map((r) => r.id).join()
  useEffect(() => { setHazir(undefined); setKaydedildi(false); setIlerleme(undefined); setHata('') }, [gun, kimlik])

  async function hazirla() {
    setHata('')
    setIlerleme(0)
    try {
      const d = await gunuHazirla(gun, raporlar, setIlerleme)
      // Paylaşım penceresi taze bir dokunuş ister, bu yüzden telefonda ikinci düğme çıkar.
      if (paylasilir(d)) setHazir(d)
      else await dosyalariVer(d)
    } catch (e) {
      setHata(hataYazisi('Dosyalar indirilemedi.', e))
    }
    setIlerleme(undefined)
  }

  const hepsi = paketler(gun)
  const adet = hepsi.reduce((a, p) => a + p.dosyalar.length, raporlar.length)
  const toplam = hepsi.reduce((a, p) => a + p.dosyalar.reduce((b, d) => b + d.boyut, 0), raporlar.reduce((a, r) => a + r.boyut, 0))
  return (
    <section aria-labelledby="dosyalar">
      <h2 id="dosyalar">Günün dosyaları</h2>
      {hepsi.map((p) => (
        <Fragment key={p.gun}>
          {p.gun !== gun.id && (
            <h3>{gun.konular.filter((k) => k.kaynak === p.gun).map((k) => k.kod).join(', ')} için {gunAy(p.gun)} paketinden</h3>
          )}
          {dosyaGruplari(gun, p.dosyalar).map((grup) => (
            <Fragment key={grup.ad}>
              {grup.ad && <h3>{grup.ad}</h3>}
              <ul className="baglar dosyalar">
                {grup.dosyalar.map((d) => (
                  <li key={d.no}>
                    <a href={dosyaYolu(p.gun, d.no, 1, gun.id)}>
                      <span>{d.no}. {d.ad}</span> <small>{d.sayfa} sayfa, {mb(d.boyut)}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </Fragment>
          ))}
        </Fragment>
      ))}
      {raporlar.length > 0 && (
        <>
          <h3>Haftanın raporları</h3>
          <ul className="baglar dosyalar">
            {raporlar.map((r) => (
              <li key={r.gun + r.id}>
                <a href={raporYolu(r.gun, r.id)}><span>{r.ad.replace('.pdf', '')}</span> <small>{mb(r.boyut)}</small></a>
              </li>
            ))}
          </ul>
        </>
      )}
      {hazir ? (
        <>
          <div className="dugmeler">
            {platform() !== 'ios' && <button onClick={() => void dosyalariKaydet(hazir).then(() => setKaydedildi(true))}>Telefona kaydet</button>}
            <button className={platform() === 'ios' ? undefined : 'ikincil'} onClick={() => dosyalariVer(hazir).catch(() => setHata('Dosyalar paylaşılamadı. Dosyaları tek tek açıp paylaşabilirsin.'))}>Dosyaları paylaş</button>
          </div>
          <p role="status">{kaydedildi ? 'Dosyalar telefonun İndirilenler klasöründe. Tarayıcı birden çok dosya için izin sorarsa izin ver.' : platform() === 'ios' ? 'Telefona kaydetmek için paylaş penceresinde “Dosyalar’a Kaydet”i seç.' : ''}</p>
        </>
      ) : (
        <button disabled={ilerleme !== undefined} onClick={() => void hazirla()}>
          {ilerleme === undefined ? `${raporlar.length ? 'Dosyaları ve raporları' : 'Günün dosyalarını'} indir (${mb(toplam)})` : `İndiriliyor, ${ilerleme}/${adet}`}
        </button>
      )}
      {hata && <p role="alert">{hata}</p>}
    </section>
  )
}

function Sorular({ gun }: { gun: Gun }) {
  const { icerik } = useOrtam()
  const kayitlar = useKayitlar()
  const isaretli = (id: string[]) => {
    const n = id.filter((x) => soruDurumu(kayitlar, x)).length
    return n ? `, ${n} işaretli` : ''
  }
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
            <span><strong>{k.baslik}</strong><small>{s.length + h.length} soru{isaretli([...s.map((x) => x.id), ...h.map(kursSoruId)])}</small></span>
          </summary>
          <ul className="soru-bag">
            {s.map((x) => (
              <li key={x.id}>
                <a href={dosyaYolu(k.kaynak!, x.dosya, x.sayfa, gun.id)}>
                  {soruAdi(x.id)}
                  {!gun.ders.includes(x.id[0]!) && ` (${icerik.program.dersler[x.id[0]!]?.kisa ?? ''})`}
                </a>
                <SoruIsareti id={x.id} ad={soruAdi(x.id)} />
              </li>
            ))}
            {h.map((x) => (
              <li key={`k${x.no}`}>
                <a href={dosyaYolu(k.kaynak!, x.dosya, x.sayfa, gun.id)}>Kurs sorusu {x.no}</a>
                <SoruIsareti id={kursSoruId(x)} ad={`Kurs sorusu ${x.no}`} />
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

export function GunIcerigi({ gun, acikKonu }: { gun: Gun; acikKonu?: string }) {
  const { icerik, tarih } = useOrtam()
  const k = useKayitlar()
  if (gun.tur === 'tatil') return <p>Bu gün için çalışma yok.</p>
  if (!gun.konular.length) return <Notlar gun={gun} />
  const saat = gun.konular.reduce((a, k) => a + (k.net_saat ?? 0), 0)
  const hafta = gun.tur === 'haftasonu' ? haftaTopla(icerik, k, gun, tarih) : undefined
  return (
    <>
      {hafta && <TekrarSorusu gun={gun} />}
      {hafta && <HaftaOzeti hafta={hafta} />}
      {gun.tur === 'kamp' && <KampZorluklari gun={gun} />}
      <GunRaporlari gun={gun} />
      <div className="gun-duzen">
        {gun.gun_basi_promptu && (
          <Prompt baslik={hafta ? 'Tekrara başlarken' : 'Derse başlarken'} metin={hafta ? haftaPromptu(gun.gun_basi_promptu, gun, hafta) : gun.gun_basi_promptu} dugme={hafta ? 'Tekrar promptunu kopyala' : 'Gün başı promptunu kopyala'}>
            Gemini’de yeni bir sohbet aç, {hafta ? 'aşağıdaki dosyayı ve haftanın raporlarını' : 'günün dosyalarını'} ekle ve bu metni yapıştır.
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
            <KonuKarti key={`${gun.id}-${k.kaynak}-${k.kod}`} gun={gun} sira={k} konu={icerik.konular[k.kod]} acik={acikKonu ? k.kod === acikKonu : i === 0 && gun.konular.length < 4} />
          ))}
        </section>
        <div>
          <Dosyalar gun={gun} raporlar={hafta?.raporlar.map((r) => ({ gun: r.gun, id: r.id, ad: raporAdi(r), boyut: r.boyut }))} />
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
