import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { BAGLI, SURUM } from './ayar'
import { Ara } from './ekranlar/Ara'
import { Ayarlar } from './ekranlar/Ayarlar'
import { Bugun } from './ekranlar/Bugun'
import { Giris } from './ekranlar/Giris'
import { GunSayfasi } from './ekranlar/GunSayfasi'
import { CihazaKur } from './ekranlar/Kurulum'
import { OrtamBaglami } from './ekranlar/ortak'
import { Ilerleme } from './ekranlar/Ilerleme'
import { Plan } from './ekranlar/Plan'
import { uyeyiGetir, vt, type Uye } from './veri/baglanti'
import { bildirimiKapat, bildirimiTazele } from './veri/bildirim'
import { depoBosalt, depoOku, depoYaz } from './veri/depo'
import { icerikGuncelle, saklananIcerik, type Icerik } from './veri/icerik'
import { bekleyenVar, gonder, kayitBaslat, useKayitlar } from './veri/kayit'
import { paketleriSil } from './veri/paket'
import { genelSaat, islemler, planUygula, type Islem, type Saat } from './veri/plan'
import { bugunTarih } from './veri/takvim'
import { useKonum, useYol } from './yol'

const Dosya = lazy(() => import('./ekranlar/Dosya').then((m) => ({ default: m.Dosya })))
const RaporDosya = lazy(() => import('./ekranlar/Dosya').then((m) => ({ default: m.RaporDosya })))

type Hal = { ad: 'bakiliyor' } | { ad: 'giris' } | { ad: 'yetkisiz' } | { ad: 'baglanti' } | { ad: 'ici'; uye: Uye; icerik: Icerik }

/** Bağlantı yokken süresi dolan oturum yenilenemez, ama çıkış da yapılmamıştır. */
const oturumSakli = () => {
  try {
    return localStorage.getItem('ymm-oturum') !== null
  } catch {
    return false
  }
}

function useTarih() {
  const [tarih, setTarih] = useState(() => bugunTarih())
  useEffect(() => {
    const bak = () => setTarih(bugunTarih())
    const z = setInterval(bak, 60_000)
    document.addEventListener('visibilitychange', bak)
    return () => {
      clearInterval(z)
      document.removeEventListener('visibilitychange', bak)
    }
  }, [])
  return tarih
}

export function Uygulama() {
  const [hal, setHal] = useState<Hal>({ ad: BAGLI ? 'bakiliyor' : 'giris' })
  const [kisi, setKisi] = useState<string | null>()
  const tarih = useTarih()
  const yol = useYol()

  useEffect(() => {
    if (!BAGLI) return
    const { data } = vt.auth.onAuthStateChange((olay, oturum) => {
      if (oturum) setKisi(oturum.user.id)
      else if (olay === 'SIGNED_OUT' || !oturumSakli()) setKisi(null)
      else setKisi('')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Bağlantı yokken oturumun yenilenmesi yarım dakika sürebilir; eldeki içerik onu beklemez.
  useEffect(() => {
    if (!BAGLI || !oturumSakli()) return
    void Promise.all([depoOku<Uye>('uye'), saklananIcerik()]).then(([uye, icerik]) => {
      if (uye && icerik) setHal((h) => (h.ad === 'bakiliyor' ? { ad: 'ici', uye, icerik } : h))
    })
  }, [])

  const ac = useCallback(async () => {
    if (kisi === undefined) return
    if (kisi === null) {
      setHal({ ad: 'giris' })
      return temizle()
    }
    // Önce cihazdaki kayıt gösterilir, sunucu arkadan yetişir.
    const [uye, icerik] = await Promise.all([depoOku<Uye>('uye'), saklananIcerik()])
    const sakli = uye && icerik && (kisi === '' || uye.kullanici === kisi) ? { uye, icerik } : undefined
    if (sakli) setHal({ ad: 'ici', ...sakli })
    if (kisi === '') return sakli ? undefined : setHal({ ad: 'baglanti' })
    const s = await uyeyiGetir(kisi)
    if ('hata' in s) {
      if (s.hata === 'baglanti') return sakli ? undefined : setHal({ ad: 'baglanti' })
      await temizle()
      return setHal({ ad: 'yetkisiz' })
    }
    await depoYaz('uye', s.uye)
    try {
      const yeni = await icerikGuncelle(sakli?.icerik)
      const son = yeni ?? sakli?.icerik
      if (son) setHal({ ad: 'ici', uye: s.uye, icerik: son })
    } catch {
      if (!sakli) setHal({ ad: 'baglanti' })
    }
    bildirimiTazele().catch(() => undefined)
  }, [kisi])
  useEffect(() => void ac(), [ac])

  useEffect(() => {
    const bak = () => document.visibilityState === 'visible' && void ac()
    addEventListener('online', bak)
    return () => removeEventListener('online', bak)
  }, [ac])

  const acik = hal.ad === 'ici'
  useEffect(() => (acik ? kayitBaslat() : undefined), [acik])

  const cik = useCallback(async () => {
    if (bekleyenVar()) await Promise.race([gonder(), new Promise((r) => setTimeout(r, 5000))])
    if (bekleyenVar() && !confirm('Bu cihazda henüz gönderilmemiş değişiklik var. Şimdi çıkarsan silinir. Yine de çıkılsın mı?')) return
    await bildirimiKapat().catch(() => undefined)
    await vt.auth.signOut({ scope: 'local' })
    await temizle()
    // Süren indirmeler kesilsin, arkadan cihaza bir şey yazmasın.
    history.replaceState(null, '', '#/')
    location.reload()
  }, [])

  // Plan yalnız düzenleme ya da saat değişince yeniden hesaplanır, her işarette değil.
  const kayitlar = useKayitlar()
  const duzen = JSON.stringify([islemler(kayitlar), genelSaat(kayitlar)])
  const ortam = useMemo(() => {
    if (hal.ad !== 'ici') return null
    const [liste, saat] = JSON.parse(duzen) as [Islem[], Saat]
    return { asil: hal.icerik, icerik: planUygula(hal.icerik, liste, saat), uye: hal.uye, tarih }
  }, [hal, tarih, duzen])
  useKonum(yol.ham)

  if (!ortam)
    return (
      <main className="dar">
        <h1>YMM Çalışma</h1>
        {hal.ad === 'bakiliyor' && <p role="status">Yükleniyor…</p>}
        {hal.ad === 'giris' && (
          <>
            <CihazaKur />
            <section aria-labelledby="giris">
              <h2 id="giris">Giriş</h2>
              {BAGLI ? <Giris /> : <p>Bu bölüm henüz bağlanmadı.</p>}
            </section>
          </>
        )}
        {(hal.ad === 'yetkisiz' || hal.ad === 'baglanti') && (
          <>
            <p role="alert">{hal.ad === 'yetkisiz' ? 'Bu hesap uygulamaya eklenmemiş.' : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'}</p>
            <div className="dugmeler">
              <button onClick={() => void ac()}>Yeniden dene</button>
              <button className="ikincil" onClick={() => void cik()}>Çıkış yap</button>
            </div>
          </>
        )}
        <footer>Sürüm {SURUM}</footer>
      </main>
    )

  const [a, b, c, no] = yol.parca
  if (a === 'gun' && b && c === 'rapor' && no)
    return (
      <OrtamBaglami value={ortam}>
        <Suspense fallback={<p role="status" className="bekle">Rapor açılıyor…</p>}>
          <RaporDosya key={no} gun={b} id={no} />
        </Suspense>
      </OrtamBaglami>
    )
  if (a === 'gun' && b && c === 'dosya')
    return (
      <OrtamBaglami value={ortam}>
        <Suspense fallback={<p role="status" className="bekle">Dosya açılıyor…</p>}>
          <Dosya key={`${b}/${no}`} gunTarihi={b} no={Number(no)} sayfa={Number(yol.sorgu.get('s')) || 1} donus={yol.sorgu.get('g') ?? b} />
        </Suspense>
      </OrtamBaglami>
    )
  const bolum = a === 'plan' || a === 'gun' ? 'plan' : a === 'ayarlar' || a === 'ilerleme' || a === 'ara' ? a : 'bugun'
  return (
    <OrtamBaglami value={ortam}>
      <div className="cati">
        <nav className="menu" aria-label="Ana menü">
          <strong>YMM Çalışma</strong>
          <a href="#/" aria-current={bolum === 'bugun' ? 'page' : undefined}><Simge yol="M5 4h14v16H5zM5 9h14M9 2v4M15 2v4M9 14l2 2 4-4" />Bugün</a>
          <a href="#/plan" aria-current={bolum === 'plan' ? 'page' : undefined}><Simge yol="M4 6h16M4 12h16M4 18h10" />Plan</a>
          <a href="#/ara" aria-current={bolum === 'ara' ? 'page' : undefined}><Simge yol="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l4.5 4.5" />Ara</a>
          <a href="#/ilerleme" aria-current={bolum === 'ilerleme' ? 'page' : undefined}><Simge yol="M5 20v-6M12 20V4M19 20v-10" />İlerleme</a>
          <a href="#/ayarlar" aria-current={bolum === 'ayarlar' ? 'page' : undefined}><Simge yol="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />Ayarlar</a>
        </nav>
        <main>
          {a === 'gun' && b ? <GunSayfasi key={yol.ham} hedef={b} konu={c === 'konu' ? no : undefined} /> : bolum === 'plan' ? <Plan /> : bolum === 'ara' ? <Ara /> : bolum === 'ilerleme' ? <Ilerleme /> : bolum === 'ayarlar' ? <Ayarlar cik={() => void cik()} /> : <Bugun />}
        </main>
      </div>
    </OrtamBaglami>
  )
}

const Simge = ({ yol }: { yol: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={yol} /></svg>
)

/** Çıkışta ders içeriği cihazda bırakılmaz. */
async function temizle() {
  await Promise.all([depoBosalt(), paketleriSil()])
}
