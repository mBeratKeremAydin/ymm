import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useKayitlar } from '../veri/kayit'
import { dosyaAdi, dosyaGetir, dosyalariVer, raporGetir } from '../veri/paket'
import { pdfAc } from '../veri/pdf'
import { raporlar } from '../veri/rapor'
import { donusYolu } from '../yol'
import { hataYazisi } from '../veri/oturum'
import { useOrtam } from './ortak'

interface Belge { pdf: PDFDocumentProxy; oranlar: number[]; dosya: File }

async function belgeAc(veri: Blob, ad: string): Promise<Belge> {
  const pdf = await pdfAc(veri)
  const oranlar = await Promise.all(
    Array.from({ length: pdf.numPages }, async (_, i) => {
      const g = (await pdf.getPage(i + 1)).getViewport({ scale: 1 })
      return g.height / g.width
    }),
  )
  return { pdf, oranlar, dosya: new File([veri], ad, { type: 'application/pdf' }) }
}

function Sayfa({ pdf, no, oran, genislik }: { pdf: PDFDocumentProxy; no: number; oran: number; genislik: number }) {
  const kutu = useRef<HTMLDivElement>(null)
  const [yakin, setYakin] = useState(false)
  const [hata, setHata] = useState(false)

  useEffect(() => {
    // Yalnız ekrana yakın sayfalar çizilir; uzaklaşan sayfanın belleği boşalır.
    const g = new IntersectionObserver(([e]) => setYakin(e!.isIntersecting), { root: kutu.current!.closest('.okuyucu-alan'), rootMargin: '100% 0px' })
    g.observe(kutu.current!)
    return () => g.disconnect()
  }, [])

  useEffect(() => {
    if (!yakin || !genislik) return
    let iptal = false
    let gorev: { cancel(): void; promise: Promise<void> } | undefined
    const tuval = document.createElement('canvas')
    void (async () => {
      try {
        const s = await pdf.getPage(no)
        if (iptal) return
        const olcek = (genislik / s.getViewport({ scale: 1 }).width) * Math.min(devicePixelRatio || 1, 2.5)
        // iPhone çok büyük tuvalleri boş gösterir.
        const sinir = Math.sqrt(12_000_000 / (genislik * genislik * oran))
        const g = s.getViewport({ scale: Math.min(olcek, (genislik / s.getViewport({ scale: 1 }).width) * sinir) })
        tuval.width = Math.floor(g.width)
        tuval.height = Math.floor(g.height)
        gorev = s.render({ canvas: tuval, viewport: g })
        await gorev.promise
        if (!iptal) {
          kutu.current?.replaceChildren(tuval)
          kutu.current?.setAttribute('data-hazir', '')
        }
      } catch (e) {
        if (!iptal) console.error('sayfa çizilemedi', no, e)
        if (!iptal) setHata(true)
      }
    })()
    return () => {
      iptal = true
      gorev?.cancel()
      tuval.width = tuval.height = 0
      tuval.remove()
      kutu.current?.removeAttribute('data-hazir')
    }
  }, [pdf, no, oran, genislik, yakin])

  return (
    <div className="sayfa" id={`s${no}`} style={{ width: genislik, height: genislik * oran }}>
      <div ref={kutu} aria-label={`Sayfa ${no}`} role="img" />
      {hata && <p role="alert">Bu sayfa gösterilemedi.</p>}
    </div>
  )
}

export function Dosya({ gunTarihi, no, sayfa, donus }: { gunTarihi: string; no: number; sayfa: number; donus: string }) {
  const { asil } = useOrtam()
  const d = asil.gunler.find((g) => g.id === gunTarihi)?.dosyalar.find((x) => x.no === no)
  const getir = useCallback(() => dosyaGetir(gunTarihi, d!), [gunTarihi, d])
  if (!d) return <Bulunamadi donus={donus} />
  return <Okuyucu baslik={d.ad} dosyaAd={dosyaAdi(gunTarihi, d)} sayfaSayisi={d.sayfa} getir={getir} sayfa={sayfa} donus={donus} />
}

export function RaporDosya({ gun, id }: { gun: string; id: string }) {
  const r = raporlar(useKayitlar(), gun).find((x) => x.id === id)
  const getir = useCallback(() => raporGetir(gun, id), [gun, id])
  if (!r) return <Bulunamadi donus={gun} />
  return <Okuyucu baslik="Gün sonu raporu" dosyaAd={`${gun} Gün Sonu Raporu.pdf`} sayfaSayisi={r.sayfa} getir={getir} sayfa={1} donus={gun} />
}

const Bulunamadi = ({ donus }: { donus: string }) => <p role="alert" className="bekle">Bu dosya bulunamadı. <a href={donusYolu(donus)}>Geri dön</a></p>

function Okuyucu({ baslik, dosyaAd, sayfaSayisi, getir, sayfa, donus }: { baslik: string; dosyaAd: string; sayfaSayisi: number; getir: () => Promise<Blob>; sayfa: number; donus: string }) {
  const [belge, setBelge] = useState<Belge>()
  const [hata, setHata] = useState('')
  const [deneme, setDeneme] = useState(0)
  const [yakinlik, setYakinlik] = useState(1)
  const [genislik, setGenislik] = useState(0)
  const [simdi, setSimdi] = useState(sayfa)
  const alan = useRef<HTMLDivElement>(null)
  const gidildi = useRef(false)

  useEffect(() => {
    let iptal = false
    let acilan: Belge | undefined
    setBelge(undefined)
    setHata('')
    gidildi.current = false
    getir()
      .then((v) => belgeAc(v, dosyaAd))
      .then((b) => {
        acilan = b
        if (iptal) void b.pdf.loadingTask.destroy()
        else setBelge(b)
      })
      .catch((e: unknown) => !iptal && setHata(hataYazisi('Dosya açılamadı.', e)))
    return () => {
      iptal = true
      void acilan?.pdf.loadingTask.destroy()
    }
  }, [getir, dosyaAd, deneme])

  useEffect(() => {
    const olc = () => alan.current && setGenislik(Math.min(alan.current.clientWidth - 16, 900) * yakinlik)
    olc()
    addEventListener('resize', olc)
    return () => removeEventListener('resize', olc)
  }, [yakinlik])

  const git = (n: number) => document.getElementById(`s${n}`)?.scrollIntoView()

  useEffect(() => {
    if (!belge || !genislik) return
    git(gidildi.current ? simdi : Math.min(sayfa, belge.pdf.numPages))
    gidildi.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [belge, genislik])

  function kaydi() {
    const ust = alan.current!.getBoundingClientRect().top
    const orta = ust + alan.current!.clientHeight / 3
    const s = [...alan.current!.querySelectorAll('.sayfa')].findIndex((e) => e.getBoundingClientRect().bottom > orta)
    if (s >= 0) setSimdi(s + 1)
  }

  return (
    <div className="okuyucu">
      <div className="okuyucu-ust">
        <a href={donusYolu(donus)} aria-label={donus === 'ara' ? 'Aramaya dön' : 'Güne dön'}>←</a>
        <strong>{baslik}</strong>
        <span className="sayfa-no" aria-live="polite">{simdi}/{sayfaSayisi}</span>
        <button aria-label="Küçült" disabled={yakinlik <= 1} onClick={() => setYakinlik((y) => Math.max(1, y - 0.5))}>−</button>
        <button aria-label="Büyüt" disabled={yakinlik >= 3} onClick={() => setYakinlik((y) => Math.min(3, y + 0.5))}>+</button>
        <button disabled={!belge} onClick={() => belge && dosyalariVer([belge.dosya]).catch(() => setHata('Dosya kaydedilemedi.'))}>Kaydet</button>
      </div>
      <div className="okuyucu-alan" ref={alan} onScroll={kaydi} tabIndex={0}>
        {hata && (
          <p role="alert">{hata} <button onClick={() => setDeneme((n) => n + 1)}>Yeniden dene</button></p>
        )}
        {!belge && !hata && <p role="status">Dosya açılıyor…</p>}
        {belge && genislik > 0 && belge.oranlar.map((o, i) => <Sayfa key={i} pdf={belge.pdf} no={i + 1} oran={o} genislik={genislik} />)}
      </div>
    </div>
  )
}
