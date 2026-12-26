export type Platform = 'ios' | 'android' | 'mac' | 'windows' | 'diger'

export function platformBul(ua: string, dokunma = 0): Platform {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  // iPadOS kendini Mac olarak tanıtır, dokunmatik oluşundan ayrılır.
  if (/Macintosh/.test(ua)) return dokunma > 1 ? 'ios' : 'mac'
  if (/Android/.test(ua)) return 'android'
  if (/Windows/.test(ua)) return 'windows'
  return 'diger'
}

export const platform = () => platformBul(navigator.userAgent, navigator.maxTouchPoints)

export const kuruluMu = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
