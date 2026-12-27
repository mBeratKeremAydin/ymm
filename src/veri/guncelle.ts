// Uygulama açılınca, öne gelince ve yarım saatte bir yeni sürüme bakar, sonra kendini yeniler.
const mesguller = new Set<symbol>()

/** Kaydedilmemiş yazı varken çağrılır; dönen işlev meşguliyeti kaldırır. */
export function mesgul(ad: string) {
  const im = Symbol(ad)
  mesguller.add(im)
  return () => {
    // Yazarken her harfte bırakılıp yeniden alınır; arada yenilenmesin diye kısa süre beklenir.
    if (mesguller.delete(im)) setTimeout(dene, 500)
  }
}

let bekleyen: ServiceWorker | null = null
let yenile = false
const dene = () => {
  if (mesguller.size > 0) return
  if (yenile) location.reload()
  else bekleyen?.postMessage('gec')
}

export async function guncellemeyiBaslat() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  const ilkKurulum = !navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (ilkKurulum && !bekleyen) return
    // Sürümü başka bir sekme de geçirmiş olabilir; burada yazı varsa kaydı beklenir.
    if (yenile) return
    yenile = true
    dene()
  })
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ git?: string }>) => {
    if (e.data?.git) location.href = e.data.git
  })

  const kayit = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
  const hazir = (sw: ServiceWorker | null) => {
    if (!sw || !navigator.serviceWorker.controller) return
    bekleyen = sw
    dene()
  }
  hazir(kayit.waiting)
  kayit.addEventListener('updatefound', () => {
    const yeni = kayit.installing
    yeni?.addEventListener('statechange', () => yeni.state === 'installed' && hazir(yeni))
  })
  const bak = () => void kayit.update().catch(() => undefined)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && bak())
  setInterval(bak, 30 * 60_000)
}
