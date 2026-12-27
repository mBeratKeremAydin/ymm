import { useCallback, useEffect, useState } from 'react'
import { BAGLI, SURUM } from './ayar'
import { Giris } from './ekranlar/Giris'
import { Bildirimler, CihazaKur } from './ekranlar/Kurulum'
import { uyeyiGetir, vt, type UyeSonucu } from './veri/baglanti'
import { bildirimiKapat, bildirimiTazele } from './veri/bildirim'

export function Uygulama() {
  // undefined: henüz bakılmadı, null: giriş yok
  const [kisi, setKisi] = useState<string | null | undefined>(BAGLI ? undefined : null)
  const [sonuc, setSonuc] = useState<UyeSonucu>()

  useEffect(() => {
    if (!BAGLI) return
    const { data } = vt.auth.onAuthStateChange((_, oturum) => setKisi(oturum?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  const getir = useCallback(async () => {
    setSonuc(undefined)
    if (!kisi) return
    const s = await uyeyiGetir(kisi)
    setSonuc(s)
    if ('uye' in s) bildirimiTazele().catch(() => undefined)
  }, [kisi])
  useEffect(() => void getir(), [getir])

  async function cik() {
    await bildirimiKapat().catch(() => undefined)
    await vt.auth.signOut({ scope: 'local' })
  }

  return (
    <main>
      <header>
        <h1>YMM Çalışma</h1>
        {sonuc && 'uye' in sonuc && <p>Merhaba {sonuc.uye.ad}. Günlük plan hazırlanıyor, yeni bölümler kendiliğinden gelecek.</p>}
      </header>
      {kisi === null && (
        <>
          <CihazaKur />
          <section aria-labelledby="giris">
            <h2 id="giris">Giriş</h2>
            {BAGLI ? <Giris /> : <p>Bu bölüm henüz bağlanmadı.</p>}
          </section>
        </>
      )}
      {kisi && !sonuc && <p role="status">Yükleniyor…</p>}
      {sonuc && 'hata' in sonuc && (
        <section>
          <p role="alert">
            {sonuc.hata === 'yetkisiz' ? 'Bu hesap uygulamaya eklenmemiş.' : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'}
          </p>
          {sonuc.hata === 'baglanti' && <button onClick={() => void getir()}>Yeniden dene</button>}
        </section>
      )}
      {sonuc && 'uye' in sonuc && (
        <>
          <CihazaKur />
          <Bildirimler />
        </>
      )}
      {kisi && (
        <button className="ikincil" onClick={() => void cik()}>
          Çıkış yap
        </button>
      )}
      <footer>Sürüm {SURUM}</footer>
    </main>
  )
}
