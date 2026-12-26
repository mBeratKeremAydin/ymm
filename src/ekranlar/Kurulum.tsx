import { useEffect, useState } from 'react'
import { BAGLI, SURUM, VAPID_ACIK } from '../ayar'
import { aboneOl, bildirimDurumu, type BildirimDurumu } from '../veri/bildirim'
import { kuruluMu, platform, type Platform } from '../veri/cihaz'

const ADIMLAR: Record<Platform, string[]> = {
  ios: [
    'Bu sayfayı Safari’de aç.',
    'Paylaş düğmesine bas.',
    '“Ana Ekrana Ekle”yi seç, sonra “Ekle”ye bas.',
    'Uygulamayı bundan sonra ana ekrandaki simgesinden aç.',
  ],
  android: [
    'Bu sayfayı Chrome’da aç.',
    'Sağ üstteki üç noktaya bas.',
    '“Ana ekrana ekle” ya da “Uygulamayı yükle”yi seç.',
    'Uygulamayı bundan sonra simgesinden aç.',
  ],
  windows: [
    'Bu sayfayı Chrome ya da Edge’de aç.',
    'Adres çubuğunun sağındaki yükleme simgesine bas.',
    '“Yükle”yi seç. Uygulama kendi penceresinde açılır.',
  ],
  mac: [
    'Safari’de Dosya menüsünden “Dock’a Ekle”yi seç.',
    'Chrome kullanıyorsan adres çubuğundaki yükleme simgesine bas.',
  ],
  diger: ['Tarayıcının menüsünden “Ana ekrana ekle” ya da “Uygulamayı yükle”yi seç.'],
}

const DURUM: Record<BildirimDurumu, string> = {
  'once-kur': 'iPhone bildirimi yalnız ana ekrana eklenen uygulamada gösterir. Önce yukarıdaki adımları yap, sonra buraya simgeden gir.',
  desteklenmiyor: 'Bu tarayıcı bildirim göstermiyor. Telefonda sistemi güncelle ya da başka bir tarayıcı dene.',
  engelli: 'Bildirimler bu cihazda engellenmiş. Cihazın ayarlarından bu uygulama için izin ver.',
  kapali: 'Ders saatinden önce ve gün sonunda hatırlatma almak için aç.',
  acik: 'Bildirimler bu cihazda açık.',
}

export function Kurulum() {
  const [durum, setDurum] = useState<BildirimDurumu>()
  const [hata, setHata] = useState('')
  const kurulu = kuruluMu()

  useEffect(() => void bildirimDurumu().then(setDurum), [])

  async function ac() {
    setHata('')
    try {
      await aboneOl()
    } catch {
      setHata('Bildirim açılamadı. İnternet bağlantını kontrol edip yeniden dene.')
    }
    setDurum(await bildirimDurumu())
  }

  return (
    <main>
      <header>
        <h1>YMM Çalışma</h1>
        <p>Uygulama hazırlanıyor. Bu cihazı şimdiden kurabilirsin, yeni bölümler kendiliğinden gelecek.</p>
      </header>

      <section aria-labelledby="kur">
        <h2 id="kur">{kurulu ? 'Uygulama bu cihazda kurulu' : 'Bu cihaza kur'}</h2>
        {!kurulu && (
          <ol>
            {ADIMLAR[platform()].map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="bildirim">
        <h2 id="bildirim">Bildirimler</h2>
        {durum && <p data-durum={durum}>{DURUM[durum]}</p>}
        {durum === 'kapali' &&
          (VAPID_ACIK && BAGLI ? (
            <button onClick={() => void ac()}>Bildirimleri aç</button>
          ) : (
            <p className="soluk">Bu bölüm henüz bağlanmadı.</p>
          ))}
        {hata && <p role="alert">{hata}</p>}
      </section>

      <footer>Sürüm {SURUM}</footer>
    </main>
  )
}
