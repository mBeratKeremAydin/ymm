import { useEffect, useState } from 'react'
import { bildirimDurumu, bildirimiAc, bildirimiKapat, denemeGonder, type BildirimDurumu } from '../veri/bildirim'
import { kuruluMu, platform, type Platform } from '../veri/cihaz'
import { bildirimAyari, hatirlatmaSaatleri, turAcik, TURLER, type BildirimTuru } from '../veri/hatirlatma'
import { degerOku, kayitYaz, useKayitlar } from '../veri/kayit'
import { genelSaat } from '../veri/plan'
import { useOrtam } from './ortak'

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
  kapali: 'Bildirimler bu cihazda kapalı.',
  acik: 'Bildirimler bu cihazda açık.',
}

/** Kişinin alacağı bildirimler. Seçim hesaba yazılır, bütün cihazlarında geçerlidir. */
function Turler() {
  const { uye } = useOrtam()
  const k = useKayitlar()
  const s = hatirlatmaSaatleri(genelSaat(k))
  const ad: Record<BildirimTuru, string> = {
    ders: `Ders hatırlatması, ders günlerinde ${s.ders}`,
    rapor: `Rapor hatırlatması, rapor yüklenmediyse ${s.rapor}`,
    tekrar: `Genel tekrar sorusu, cumartesi ${s.ders}`,
    haber: 'Gün sonu raporu yüklenince haber',
    tarih: 'Önemli tarihler, günü gelince 09.00',
  }
  return (
    <ul className="adimlar">
      {TURLER[uye.rol].map((t) => (
        <li key={t}>
          <label>
            <input type="checkbox" checked={turAcik(k, uye.kullanici, t)} onChange={(e) => kayitYaz(bildirimAyari(uye.kullanici), { ...degerOku(k, bildirimAyari(uye.kullanici)), [t]: e.target.checked })} />
            <span>{ad[t]}</span>
          </label>
        </li>
      ))}
    </ul>
  )
}

export function CihazaKur() {
  if (kuruluMu()) return null
  return (
    <section aria-labelledby="kur">
      <h2 id="kur">Bu cihaza kur</h2>
      <ol>
        {ADIMLAR[platform()].map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ol>
    </section>
  )
}

export function Bildirimler() {
  const [durum, setDurum] = useState<BildirimDurumu>()
  const [mesaj, setMesaj] = useState('')
  const [hata, setHata] = useState('')
  const [bekle, setBekle] = useState(false)

  useEffect(() => void bildirimDurumu().then(setDurum), [])

  async function yap(is: () => Promise<void>, basarisiz: string, basarili = '', beklerken = '') {
    setHata('')
    setMesaj(beklerken)
    setBekle(true)
    try {
      await is()
      setMesaj(basarili)
    } catch {
      setMesaj('')
      setHata(`${basarisiz} İnternet bağlantını kontrol edip yeniden dene.`)
    }
    setDurum(await bildirimDurumu())
    setBekle(false)
  }

  return (
    <section aria-labelledby="bildirim">
      <h2 id="bildirim">Bildirimler</h2>
      <Turler />
      {durum && <p data-durum={durum}>{DURUM[durum]}</p>}
      {durum === 'kapali' && (
        <button
          disabled={bekle}
          onClick={() => void yap(bildirimiAc, 'Bildirim açılamadı.', '', 'Açılıyor. İlk açılışta bir dakikayı bulabilir, bu ekranda bekle.')}
        >
          Bildirimleri aç
        </button>
      )}
      {durum === 'acik' && (
        <div className="dugmeler">
          <button
            disabled={bekle}
            onClick={() => void yap(denemeGonder, 'Deneme bildirimi gönderilemedi.', '15 saniye içinde gelecek. Şimdi uygulamadan çık ve bekle.')}
          >
            Deneme bildirimi gönder
          </button>
          <button className="ikincil" disabled={bekle} onClick={() => void yap(bildirimiKapat, 'Bildirim kapatılamadı.')}>
            Bu cihazda kapat
          </button>
        </div>
      )}
      {mesaj && <p role="status">{mesaj}</p>}
      {hata && <p role="alert">{hata}</p>}
    </section>
  )
}
