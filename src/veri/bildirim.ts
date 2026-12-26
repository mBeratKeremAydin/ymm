import { VAPID_ACIK } from '../ayar'
import { kuruluMu, platform, type Platform } from './cihaz'

export type BildirimDurumu = 'once-kur' | 'desteklenmiyor' | 'engelli' | 'kapali' | 'acik'

export function durumHesapla(o: {
  platform: Platform
  kurulu: boolean
  destek: boolean
  izin: NotificationPermission
  abone: boolean
}): BildirimDurumu {
  // iPhone bildirimi yalnız ana ekrana eklenen uygulamada verir.
  if (o.platform === 'ios' && !o.kurulu) return 'once-kur'
  if (!o.destek) return 'desteklenmiyor'
  if (o.izin === 'denied') return 'engelli'
  return o.izin === 'granted' && o.abone ? 'acik' : 'kapali'
}

const destek = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export async function bildirimDurumu(): Promise<BildirimDurumu> {
  const kayit = destek() ? await navigator.serviceWorker.getRegistration() : undefined
  const abone = Boolean(await kayit?.pushManager.getSubscription())
  return durumHesapla({
    platform: platform(),
    kurulu: kuruluMu(),
    destek: destek(),
    izin: destek() ? Notification.permission : 'default',
    abone,
  })
}

export function anahtarCoz(b64: string): Uint8Array<ArrayBuffer> {
  const ham = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(ham, (c) => c.charCodeAt(0))
}

/** Bir düğmeye basılınca çağrılmalı; tarayıcılar izni yalnız o zaman sorar. */
export async function aboneOl(anahtar = VAPID_ACIK): Promise<PushSubscription | null> {
  if ((await Notification.requestPermission()) !== 'granted') return null
  const kayit = await navigator.serviceWorker.ready
  return (
    (await kayit.pushManager.getSubscription()) ??
    kayit.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtarCoz(anahtar) })
  )
}
