import { useId, useState } from 'react'
import type { Gun } from '../veri/icerik'
import { geriAl, islemYaz } from '../veri/planYaz'
import { geriAlinirMi, hedefBak, islemler, planUygula, saatYazisi, sirasiBozulan, type Hedef, type Islem } from '../veri/plan'
import { eksikKonular } from '../veri/ilerleme'
import { useKayitlar } from '../veri/kayit'
import { gunAy, kisaTarih, saatYaz, zamanYaz } from '../veri/takvim'
import { gunKisa, useOrtam } from './ortak'

export type Taslak = Pick<Islem, 'yazi' | 'gun' | 'saat' | 'konu' | 'atla'>

export function useDuzenle() {
  const { asil, icerik, uye } = useOrtam()
  const hepsi = islemler(useKayitlar())
  return {
    uygula: (t: Taslak) => islemYaz({ ...t, kim: uye.kullanici }),
    /** Bu değişiklik yeni bir sıra bozukluğu doğurur mu? */
    uyari(t: Taslak) {
      const once = sirasiBozulan(icerik)
      const bozulan = sirasiBozulan(planUygula(asil, [...hepsi, { ...t, an: Infinity, kim: '' }])).filter((k) => !once.includes(k))
      return bozulan.length ? `${bozulan.join(', ')} konusunun devamı, ilk bölümünden önceki bir güne düşecek.` : ''
    },
  }
}

export function GeriAl({ anahtar }: { anahtar: string }) {
  const { asil, uye } = useOrtam()
  const hepsi = islemler(useKayitlar())
  const [hata, setHata] = useState('')
  const i = hepsi.find((x) => x.anahtar === anahtar)
  if (!i || i.geri) return null
  return (
    <>
      <button
        className="ikincil"
        onClick={() => (geriAlinirMi(asil, hepsi, anahtar) ? geriAl(i, uye.kullanici) : setHata('Bunu geri alınca iki ders aynı güne düşüyor. Önce sonraki değişikliği geri al.'))}
      >
        Geri al
      </button>
      {hata && <p role="alert">{hata}</p>}
    </>
  )
}

export function Tasi({ gun, bitti }: { gun: Gun; bitti: (a: string) => void }) {
  const { icerik, tarih } = useOrtam()
  const { uygula, uyari } = useDuzenle()
  const eksik = eksikKonular(gun, useKayitlar())
  const [hedef, setHedef] = useState('')
  const id = useId()
  const h = hedef && hedef !== gun.tarih ? hedefBak(icerik, gun, hedef, tarih) : undefined
  const ad = (g: Gun) => `${gunAy(g.tarih)} ${gunKisa(icerik, g)}`
  const taslak: Taslak | undefined =
    h?.tur === 'bos'
      ? { gun: { [gun.id]: hedef }, yazi: `${ad(gun)} → ${gunAy(hedef)}` }
      : h?.tur === 'dolu'
        ? { gun: { [gun.id]: hedef, [h.gun.id]: gun.tarih }, yazi: `${ad(gun)} ile ${ad(h.gun)} yer değiştirdi` }
        : h?.tur === 'ekle' && eksik.length
          ? { konu: Object.fromEntries(eksik.map((k) => [`${k.kaynak}:${k.kod}`, { g: h.gun.id }])), yazi: `${eksik.map((k) => k.kod).join(', ')} ${gunAy(gun.tarih)} → ${gunAy(hedef)}` }
          : undefined
  const uyar = taslak && uyari(taslak)
  const topla = (l: Gun['konular']) => l.reduce((a, k) => a + (k.net_saat ?? 0), 0)
  function hedefYazisi(x: Hedef) {
    if (x.tur === 'olmaz') return x.neden
    if (x.tur === 'bos') return 'bu günde ders yok.'
    const var_ = `${gunKisa(icerik, x.gun)} var (${x.gun.konular.map((k) => k.kod).join(', ')}).`
    if (x.tur === 'dolu') return `${var_} O ders ${gunAy(gun.tarih)} gününe geçecek.`
    return eksik.length ? `${var_} ${eksik.map((k) => k.kod).join(', ')} bu güne eklenecek, gün toplam ${saatYaz(topla(x.gun.konular) + topla(eksik))} olacak.` : `${var_} Bu dersin eksik konusu yok.`
  }
  return (
    <fieldset>
      <legend>Başka güne taşı</legend>
      <label htmlFor={id}>Yeni tarih</label>
      <input id={id} type="date" min={tarih > icerik.program.baslangic ? tarih : icerik.program.baslangic} max={icerik.program.bitis} value={hedef} onChange={(e) => setHedef(e.target.value)} />
      {h && (
        <p role="status">
{kisaTarih(hedef)}: {hedefYazisi(h)}
        </p>
      )}
      {uyar && <p className="uyari">{uyar}</p>}
      {taslak && <button onClick={() => bitti(uygula(taslak))}>{h!.tur === 'bos' ? 'Taşı' : h!.tur === 'ekle' ? 'Bu güne ekle' : 'Yerlerini değiştir'}</button>}
    </fieldset>
  )
}

function Konular({ gun, bitti }: { gun: Gun; bitti: (a: string) => void }) {
  const { icerik, tarih } = useOrtam()
  const { uygula, uyari } = useDuzenle()
  const [sec, setSec] = useState<Record<string, { g?: string; s?: number }>>({})
  const hedefler = icerik.gunler.filter((g) => g.tur === 'konu' && (g.id === gun.id || g.tarih >= tarih))
  const anahtar = (k: Gun['konular'][number]) => `${k.kaynak}:${k.kod}`
  const degisen = gun.konular
    .map((k) => {
      const s = sec[anahtar(k)]
      return { k, g: s?.g && s.g !== gun.id ? s.g : undefined, s: s?.s && s.s !== k.net_saat ? s.s : undefined }
    })
    .filter((x) => x.g || x.s)
  const gunBul = (g: string) => icerik.gunler.find((x) => x.id === g)!
  const taslak: Taslak = {
    konu: Object.fromEntries(degisen.map(({ k, g, s }) => [anahtar(k), { ...(g && { g }), ...(s && { s }) }])),
    yazi: degisen.map(({ k, g, s }) => `${k.kod}${g ? ` ${gunAy(gun.tarih)} → ${gunAy(gunBul(g).tarih)}` : ''}${s ? `${g ? ',' : ''} ${saatYaz(s)}` : ''}`).join('; '),
  }
  const topla = (g: Gun) => g.konular.reduce((a, k) => a + (k.net_saat ?? 0), 0)
  const toplam = new Map<string, number>([[gun.id, topla(gun)]])
  for (const { k, g, s } of degisen) {
    toplam.set(gun.id, toplam.get(gun.id)! - (k.net_saat ?? 0) + (g ? 0 : s!))
    if (g) toplam.set(g, (toplam.get(g) ?? topla(gunBul(g))) + (s ?? k.net_saat ?? 0))
  }
  const uyar = degisen.length > 0 && uyari(taslak)
  return (
    <fieldset>
      <legend>Konular</legend>
      {gun.konular.map((k) => {
        const a = anahtar(k)
        return (
          <div key={a} className="konu-satir">
            <strong>{k.kod} {k.baslik}</strong>
            <label>
              <span>Süre</span>
              <select value={sec[a]?.s ?? k.net_saat} onChange={(e) => setSec({ ...sec, [a]: { ...sec[a], s: Number(e.target.value) } })}>
                {Array.from({ length: 12 }, (_, i) => (i + 1) / 2).map((s) => <option key={s} value={s}>{saatYaz(s)}</option>)}
              </select>
            </label>
            <label>
              <span>Gün</span>
              <select value={sec[a]?.g ?? gun.id} onChange={(e) => setSec({ ...sec, [a]: { ...sec[a], g: e.target.value } })}>
                {hedefler.map((g) => <option key={g.id} value={g.id}>{g.id === gun.id ? 'Bu gün' : `${gunAy(g.tarih)} ${gunKisa(icerik, g)}`}</option>)}
              </select>
            </label>
          </div>
        )
      })}
      {degisen.length > 0 && <p role="status">Yeni toplam: {[...toplam].map(([g, s]) => `${gunAy(gunBul(g).tarih)} ${saatYaz(s)}`).join(', ')}.</p>}
      {uyar && <p className="uyari">{uyar}</p>}
      <button disabled={!degisen.length} onClick={() => { bitti(uygula(taslak)); setSec({}) }}>Konuları kaydet</button>
    </fieldset>
  )
}

export function SaatSec({ saat, kaydet, dugme }: { saat: { bas: string; bit: string }; kaydet: (s: { bas: string; bit: string }) => void; dugme: string }) {
  const [s, setS] = useState(saat)
  const gecerli = s.bas !== '' && s.bas < s.bit
  return (
    <>
      <div className="saat-sec">
        <label><span>Başlangıç</span><input type="time" value={s.bas} onChange={(e) => setS({ ...s, bas: e.target.value })} /></label>
        <label><span>Bitiş</span><input type="time" value={s.bit} onChange={(e) => setS({ ...s, bit: e.target.value })} /></label>
      </div>
      {!gecerli && <p role="alert">Bitiş saati başlangıçtan sonra olmalı.</p>}
      <button disabled={!gecerli || (s.bas === saat.bas && s.bit === saat.bit)} onClick={() => kaydet(s)}>{dugme}</button>
    </>
  )
}

export function Duzenle({ gun }: { gun: Gun }) {
  const { uygula } = useDuzenle()
  const [son, setSon] = useState('')
  const kayitli = islemler(useKayitlar()).find((i) => i.anahtar === son)
  if (gun.tur !== 'konu' && gun.tur !== 'kamp') return null
  return (
    <details className="duzenle">
      <summary>Günü düzenle</summary>
      <div className="duzenle-ic">
        {gun.tur === 'konu' && <Tasi key={gun.tarih} gun={gun} bitti={setSon} />}
        {gun.tur === 'konu' && gun.konular.length > 0 && <Konular gun={gun} bitti={setSon} />}
        <fieldset>
          <legend>Bu günün ders saati</legend>
          <SaatSec key={saatYazisi(gun.saat!)} saat={gun.saat!} dugme="Saati kaydet" kaydet={(s) => setSon(uygula({ saat: { [gun.id]: s }, yazi: `${gunAy(gun.tarih)} ders saati ${saatYazisi(s)}` }))} />
        </fieldset>
      </div>
      {kayitli && (
        <div className="kaydedildi">
          <p role="status">{kayitli.geri ? 'Geri alındı' : 'Kaydedildi'}: {kayitli.yazi}</p>
          <GeriAl anahtar={kayitli.anahtar} />
        </div>
      )}
    </details>
  )
}

export function Degisiklikler() {
  const k = useKayitlar()
  const hepsi = islemler(k).reverse()
  if (!hepsi.length) return <p>Planda henüz değişiklik yapılmadı.</p>
  return (
    <ul className="degisiklikler">
      {hepsi.map((i) => (
        <li key={i.anahtar} className={i.geri ? 'gecti' : ''}>
          <div>
            <strong>{i.yazi}</strong>
            <small>{k.kisiler[i.kim] ?? ''} {zamanYaz(new Date(i.an).toISOString())}{i.geri && ` · ${k.kisiler[i.geri] ?? ''} geri aldı`}</small>
          </div>
          <GeriAl anahtar={i.anahtar} />
        </li>
      ))}
    </ul>
  )
}
