import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { dosyaAdi, dosyaGetir, dosyalariVer } from '../veri/paket'
import { gunYolu } from '../yol'
import { useOrtam } from './ortak'

interface Belge { pdf: PDFDocumentProxy; oranlar: number[]; dosya: File }

async function belgeAc(veri: Blob, ad: string): Promise<Belge> {
  const [pdfjs, isci] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = isci.default
  const pdf = await pdfjs.getDocument({ data: await veri.arrayBuffer(), wasmUrl: `${import.meta.env.BASE_URL}pdf-coz/` }).promise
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
  const gun = asil.gunler.find((g) => g.id === gunTarihi)
  const d = gun?.dosyalar.find((x) => x.no === no)
  const [belge, setBelge] = useState<Belge>()
  const [hata, setHata] = useState('')
  const [deneme, setDeneme] = useState(0)
  const [yakinlik, setYakinlik] = useState(1)
  const [genislik, setGenislik] = useState(0)
  const [simdi, setSimdi] = useState(sayfa)
  const alan = useRef<HTMLDivElement>(null)
  const gidildi = useRef(false)

  useEffect(() => {
    if (!d) return
    let iptal = false
    let acilan: Belge | undefined
    setBelge(undefined)
    setHata('')
    gidildi.current = false
    dosyaGetir(gunTarihi, d)
      .then((v) => belgeAc(v, dosyaAdi(gunTarihi, d)))
      .then((b) => {
        acilan = b
        if (iptal) void b.pdf.loadingTask.destroy()
        else setBelge(b)
      })
      .catch(() => !iptal && setHata('Dosya açılamadı. İnternet bağlantını kontrol edip yeniden dene.'))
    return () => {
      iptal = true
      void acilan?.pdf.loadingTask.destroy()
    }
  }, [gunTarihi, d, deneme])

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

  if (!d) return <p role="alert">Bu dosya bulunamadı. <a href={gunYolu(donus)}>Güne dön</a></p>
  return (
    <div className="okuyucu">
      <div className="okuyucu-ust">
        <a href={gunYolu(donus)} aria-label="Güne dön">←</a>
        <strong>{d.ad}</strong>
        <span className="sayfa-no" aria-live="polite">{simdi}/{d.sayfa}</span>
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
