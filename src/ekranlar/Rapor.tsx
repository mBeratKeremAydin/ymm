import { useEffect, useState, type ReactNode } from 'react'
import type { Gun } from '../veri/icerik'
import { hataYazisi } from '../veri/oturum'
import { mesgul } from '../veri/guncelle'
import { useKayitlar } from '../veri/kayit'
import { gunUyar, raporDuzelt, raporHazirla, raporKaldir, raporlar, raporYukle, SINIR, type Hazir, type Rapor } from '../veri/rapor'
import { bosMu, type Anlasildi, type KonuDurum, type RaporIcerigi, type Sonuc } from '../veri/raporCoz'
import { gunAy, kisaTarih, zamanYaz } from '../veri/takvim'
import { gunYolu, raporYolu } from '../yol'
import { useOrtam } from './ortak'

const DURUM: Record<KonuDurum, string> = { calisildi: '✓ Çalışıldı', kismen: '◐ Kısmen', calisilmadi: '○ Çalışılmadı' }
export const ANLASILDI: Record<Anlasildi, string> = { evet: 'Anlaşıldı', kismen: 'Kısmen anlaşıldı', hayir: 'Anlaşılmadı' }
export const SONUC: Record<Sonuc, string> = { dogru: '✓ Doğru', eksik: '◐ Eksik', yanlis: '✗ Yanlış' }

export function RaporYukle({ gun }: { gun: Gun }) {
  const { icerik, uye } = useOrtam()
  const k = useKayitlar()
  const [hal, setHal] = useState<'' | 'okunuyor' | 'yukleniyor'>('')
  const [hazir, setHazir] = useState<Hazir>()
  const [hata, setHata] = useState('')
  const [bitti, setBitti] = useState<{ gun: string; tarih: string; bos: boolean }>()

  async function yukle(h: Hazir, hedef: Gun) {
    setHal('yukleniyor')
    setHata('')
    const birak = mesgul('rapor')
    const sorun = await raporYukle(h, hedef, uye.kullanici, k).then(() => undefined, (e: unknown) => hataYazisi('Rapor yüklenemedi.', e))
    birak()
    setHal('')
    if (sorun) {
      setHazir(h)
      return setHata(sorun)
    }
    setHazir(undefined)
    setBitti({ gun: hedef.id, tarih: hedef.tarih, bos: bosMu(h.okunan) })
  }

  async function sec(dosya: File) {
    setHata('')
    setBitti(undefined)
    setHazir(undefined)
    setHal('okunuyor')
    const h = await raporHazirla(dosya, icerik)
    setHal('')
    if ('hata' in h) return setHata(h.hata)
    // Tarihi tutuyorsa sorulacak bir şey yok.
    if (gunUyar(h, gun, icerik).uyar) return yukle(h, gun)
    setHazir(h)
  }

  const uyum = hazir && gunUyar(hazir, gun, icerik)
  const dogru = uyum && !uyum.uyar ? uyum.dogru : undefined
  return (
    <section id="rapor-yukle" aria-label="Rapor yükleme">
      {!hazir && (
        <label className="dugme dosya-sec">
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={hal !== ''}
            onChange={(e) => {
              const d = e.target.files?.[0]
              // Aynı dosya yeniden seçilebilsin.
              e.target.value = ''
              if (d) void sec(d)
            }}
          />
          {hal === 'okunuyor' ? 'Rapor okunuyor…' : hal === 'yukleniyor' ? 'Rapor yükleniyor…' : raporlar(k, gun.id).length ? 'Başka rapor yükle (PDF)' : 'Gün sonu raporunu yükle (PDF)'}
        </label>
      )}
      {hazir && uyum && (
        <div className="uyari">
          {uyum.uyar ? <p>{hazir.dosya.name}</p> : <p>Bu rapor {gunAy(uyum.tarih)} tarihli, açık olan gün {kisaTarih(gun.tarih)}. Hangi güne yüklensin?</p>}
          <div className="dugmeler">
            {dogru && <button disabled={hal !== ''} onClick={() => void yukle(hazir, dogru)}>{kisaTarih(dogru.tarih)} gününe yükle</button>}
            <button className={dogru ? 'ikincil' : undefined} disabled={hal !== ''} onClick={() => void yukle(hazir, gun)}>
              {uyum.uyar ? 'Yeniden dene' : `Yine de ${kisaTarih(gun.tarih)} gününe yükle`}
            </button>
            <button className="ikincil" disabled={hal !== ''} onClick={() => { setHazir(undefined); setHata('') }}>Vazgeç</button>
          </div>
        </div>
      )}
      <div role="status">
        {bitti && (
          <p>
            Rapor {kisaTarih(bitti.tarih)} gününe yüklendi.
            {bitti.bos && ' Kayıt satırları okunamadı, PDF saklandı. Bilgileri elle ekleyebilirsin.'}{' '}
            {bitti.gun === gun.id ? <button className="ikincil" onClick={() => document.getElementById('gun-raporu')?.scrollIntoView()}>Rapora bak</button> : <a href={gunYolu(bitti.gun)}>O güne git</a>}
          </p>
        )}
      </div>
      {hata && <p role="alert">{hata}</p>}
    </section>
  )
}

/** Planlanan konular ile raporda yazanlar yan yana görünür. */
export function GunRaporlari({ gun }: { gun: Gun }) {
  const liste = raporlar(useKayitlar(), gun.id)
  if (!liste.length) return null
  return (
    <div id="gun-raporu">
      {liste.map((r, i) => <RaporOzeti key={r.anahtar} r={r} gun={gun} baslik={liste.length > 1 ? `${i + 1}. rapor` : 'Gün sonu raporu'} />)}
    </div>
  )
}

export function Bolum({ ad, children }: { ad: string; children: ReactNode }) {
  return <><h3>{ad}</h3><ul>{children}</ul></>
}

function RaporOzeti({ r, gun, baslik }: { r: Rapor; gun: Gun; baslik: string }) {
  const { icerik } = useOrtam()
  const k = useKayitlar()
  const [hal, setHal] = useState<'' | 'duzelt' | 'kaldir'>('')
  if (hal === 'duzelt') return <Duzelt r={r} gun={gun} bitti={() => setHal('')} />
  const durum = new Map(r.konu.map((x) => [x.kod, x.durum]))
  const kodlar = [...new Set([...gun.konular.map((x) => x.kod), ...durum.keys()])]
  const planda = new Set(gun.konular.map((x) => x.kod))
  const bos = bosMu(r)
  return (
    <section className="rapor" aria-label={baslik}>
      <h2>{baslik}</h2>
      <p><small>{k.kisiler[r.kim] ?? ''} {zamanYaz(new Date(r.an).toISOString())}{r.elle && ', bilgiler elle düzeltildi'}</small></p>
      {bos ? (
        <p className="uyari">Rapordaki kayıt satırları okunamadı. PDF duruyor, bilgileri elle ekleyebilirsin.</p>
      ) : (
        <>
          <Bolum ad="Konular">
            {kodlar.map((kod) => (
              <li key={kod}>{kod} {icerik.konular[kod]?.baslik} <em>{durum.has(kod) ? DURUM[durum.get(kod)!] : 'Raporda yok'}{!planda.has(kod) && ', bu günün planında yok'}</em></li>
            ))}
          </Bolum>
          {r.zor.length > 0 && <Bolum ad="Zorlanılan yerler">{r.zor.map((x, i) => <li key={i}>{x.kod}: {x.nokta} <em>{ANLASILDI[x.anlasildi]}</em></li>)}</Bolum>}
          {r.soru.length > 0 && <Bolum ad="Çözülen sorular">{r.soru.map((x, i) => <li key={i}>{x.kod}: {x.soru} <em>{SONUC[x.sonuc]}</em></li>)}</Bolum>}
          {r.tekrar.length > 0 && <Bolum ad="Hafta sonu tekrarına girecekler">{r.tekrar.map((x, i) => <li key={i}>{x.kod}: {x.madde}</li>)}</Bolum>}
          {r.okunamayan > 0 && <p className="uyari">{r.okunamayan} kayıt satırı alınamadı. PDF’ten bakıp elle ekleyebilirsin.</p>}
        </>
      )}
      {hal === 'kaldir' ? (
        <div className="uyari">
          <p>Rapor bu günden kaldırılsın mı? Konu işaretleri değişmez.</p>
          <div className="dugmeler">
            <button onClick={() => raporKaldir(r, gun, k)}>Kaldır</button>
            <button className="ikincil" onClick={() => setHal('')}>Vazgeç</button>
          </div>
        </div>
      ) : (
        <div className="dugmeler">
          <a className="dugme" href={raporYolu(r.gun, r.id)}>Raporu aç</a>
          <button className="ikincil" onClick={() => setHal('duzelt')}>{bos ? 'Bilgileri elle gir' : 'Bilgileri düzelt'}</button>
          <button className="ikincil" onClick={() => setHal('kaldir')}>Kaldır</button>
        </div>
      )}
    </section>
  )
}

function Sec<T extends string>({ ad, deger, secenek, sec }: { ad: string; deger: T; secenek: Record<T, string> | [T, string][]; sec: (d: T) => void }) {
  const liste = (Array.isArray(secenek) ? secenek : Object.entries(secenek)) as [T, string][]
  return (
    <select aria-label={ad} value={deger} onChange={(e) => sec(e.target.value as T)}>
      {liste.map(([d, y]) => <option key={d} value={d}>{y}</option>)}
    </select>
  )
}

function Duzelt({ r, gun, bitti }: { r: Rapor; gun: Gun; bitti: () => void }) {
  const { icerik } = useOrtam()
  const k = useKayitlar()
  const [t, setT] = useState<RaporIcerigi>(() => ({ konu: r.konu, zor: r.zor, soru: r.soru, tekrar: r.tekrar }))
  useEffect(() => mesgul('rapor-duzelt'), [])
  const kodlar = [...new Set([...gun.konular.map((x) => x.kod), ...r.konu.map((x) => x.kod), ...[...r.zor, ...r.soru, ...r.tekrar].map((x) => x.kod)])]
  const kodSecenek = kodlar.map((x): [string, string] => [x, `${x} ${icerik.konular[x]?.baslik ?? ''}`])
  const ilk = kodlar[0]!
  type Tur = 'zor' | 'soru' | 'tekrar'
  const degis = (tur: Tur, i: number, ek: object) => setT({ ...t, [tur]: t[tur].map((x, n) => (n === i ? { ...x, ...ek } : x)) })
  const ekle = (tur: Tur, x: object) => setT({ ...t, [tur]: [...t[tur], x] })
  const sil = (tur: Tur, i: number) => setT({ ...t, [tur]: (t[tur] as object[]).filter((_, n) => n !== i) })
  const kodSec = (tur: Tur, i: number) => <Sec ad="Konu" deger={t[tur][i]!.kod} secenek={kodSecenek} sec={(kod) => degis(tur, i, { kod })} />
  const silDugme = (tur: Tur, i: number) => <button className="ikincil" onClick={() => sil(tur, i)}>Satırı sil</button>

  function kaydet() {
    const dolu = (s: string) => s.trim() !== ''
    raporDuzelt(r, gun, { konu: t.konu, zor: t.zor.filter((x) => dolu(x.nokta)), soru: t.soru.filter((x) => dolu(x.soru)), tekrar: t.tekrar.filter((x) => dolu(x.madde)) }, k)
    bitti()
  }
  return (
    <section className="rapor" aria-label="Rapor bilgileri">
      <h2>Rapor bilgileri</h2>
      <h3>Konular</h3>
      {kodSecenek.map(([kod, ad]) => (
        <label key={kod} className="rapor-satir">
          {ad}
          <Sec<KonuDurum | ''>
            ad={`${kod} durumu`}
            deger={t.konu.find((x) => x.kod === kod)?.durum ?? ''}
            secenek={[['', 'Seçilmedi'], ...(Object.entries(DURUM) as [KonuDurum, string][])]}
            sec={(durum) => setT({ ...t, konu: [...t.konu.filter((x) => x.kod !== kod), ...(durum ? [{ kod, durum }] : [])] })}
          />
        </label>
      ))}
      <h3>Zorlanılan yerler</h3>
      {t.zor.map((x, i) => (
        <div key={i} className="rapor-satir">
          {kodSec('zor', i)}
          <input aria-label="Zorlanılan nokta" placeholder="Zorlanılan nokta" maxLength={SINIR.yazi} value={x.nokta} onChange={(e) => degis('zor', i, { nokta: e.target.value })} />
          <Sec ad="Anlaşıldı mı" deger={x.anlasildi} secenek={ANLASILDI} sec={(anlasildi) => degis('zor', i, { anlasildi })} />
          {silDugme('zor', i)}
        </div>
      ))}
      {t.zor.length < SINIR.zor && <button className="ikincil" onClick={() => ekle('zor', { kod: ilk, nokta: '', anlasildi: 'kismen' })}>Zorlanılan yer ekle</button>}
      <h3>Çözülen sorular</h3>
      {t.soru.map((x, i) => (
        <div key={i} className="rapor-satir">
          {kodSec('soru', i)}
          <input aria-label="Soru" placeholder="Sınav dönemi ve soru no" maxLength={SINIR.soruAdi} value={x.soru} onChange={(e) => degis('soru', i, { soru: e.target.value })} />
          <Sec ad="Sonuç" deger={x.sonuc} secenek={SONUC} sec={(sonuc) => degis('soru', i, { sonuc })} />
          {silDugme('soru', i)}
        </div>
      ))}
      {t.soru.length < SINIR.soru && <button className="ikincil" onClick={() => ekle('soru', { kod: ilk, soru: '', sonuc: 'dogru' })}>Soru ekle</button>}
      <h3>Hafta sonu tekrarına girecekler</h3>
      {t.tekrar.map((x, i) => (
        <div key={i} className="rapor-satir">
          {kodSec('tekrar', i)}
          <input aria-label="Tekrar edilecek madde" placeholder="Tekrar edilecek madde" maxLength={SINIR.yazi} value={x.madde} onChange={(e) => degis('tekrar', i, { madde: e.target.value })} />
          {silDugme('tekrar', i)}
        </div>
      ))}
      {t.tekrar.length < SINIR.tekrar && <button className="ikincil" onClick={() => ekle('tekrar', { kod: ilk, madde: '' })}>Tekrar maddesi ekle</button>}
      <div className="dugmeler">
        <button onClick={kaydet}>Kaydet</button>
        <button className="ikincil" onClick={bitti}>Vazgeç</button>
      </div>
    </section>
  )
}
