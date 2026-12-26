export interface BildirimIcerik {
  baslik: string
  metin: string
  adres: string
  etiket: string
}

const yazi = (d: unknown, yedek: string) => (typeof d === 'string' && d.trim() ? d : yedek)

/** Gelen veri bozuk olsa da bir bildirim üretir: iPhone, boş geçen bildirimlerden sonra aboneliği iptal eder. */
export function icerikOku(ham: string | undefined, kapsam: string): BildirimIcerik {
  let v: Record<string, unknown> = {}
  try {
    const o: unknown = JSON.parse(ham ?? '')
    if (o && typeof o === 'object') v = o as Record<string, unknown>
  } catch {
    /* yedek metin kullanılır */
  }
  let adres = kapsam
  try {
    const a = new URL(yazi(v.adres, ''), kapsam)
    if (a.href.startsWith(kapsam)) adres = a.href
  } catch {
    /* açılış sayfası kullanılır */
  }
  return {
    baslik: yazi(v.baslik, 'YMM Çalışma'),
    metin: yazi(v.metin, 'Yeni bir hatırlatma var.'),
    adres,
    etiket: yazi(v.etiket, 'genel'),
  }
}
