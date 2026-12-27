import { VAPID_ACIK } from '../ayar'
import { vt } from './baglanti'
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

const ayniAnahtar = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  const x = new Uint8Array(a ?? new ArrayBuffer(0))
  return x.length === b.length && x.every((v, i) => v === b[i])
}

async function kaydet(abone: PushSubscription) {
  const j = abone.toJSON()
  const { error } = await vt.rpc('abone_kaydet', { uc: j.endpoint, p256dh: j.keys?.p256dh, gizli: j.keys?.auth, cihaz: platform() })
  if (error) throw error
}

async function abonelik(): Promise<PushSubscription> {
  const anahtar = anahtarCoz(VAPID_ACIK)
  const kayit = await navigator.serviceWorker.ready
  const eski = await kayit.pushManager.getSubscription()
  if (eski && ayniAnahtar(eski.options.applicationServerKey, anahtar)) return eski
  await eski?.unsubscribe()
  return kayit.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtar })
}

/** Bir düğmeye basılınca çağrılmalı; tarayıcılar izni yalnız o zaman sorar. */
export async function bildirimiAc(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') return
  await kaydet(await abonelik())
}

/** Her açılışta çağrılır: cihazın aboneliği yenilenmişse sunucudaki kayıt da yenilenir. */
export async function bildirimiTazele(): Promise<void> {
  if ((await bildirimDurumu()) !== 'acik') return
  const abone = await abonelik()
  const { data, error } = await vt.from('bildirim_aboneligi').select('uc').eq('uc', abone.endpoint)
  if (error) throw error
  // Sunucu ölen aboneliği siler; aynısını geri yazmak bildirimi hiç getirmezdi.
  if (!data.length) await abone.unsubscribe()
  await kaydet(data.length ? abone : await abonelik())
}

export async function bildirimiKapat(): Promise<void> {
  const kayit = destek() ? await navigator.serviceWorker.getRegistration() : undefined
  const abone = await kayit?.pushManager.getSubscription()
  if (!abone) return
  await vt.from('bildirim_aboneligi').delete().eq('uc', abone.endpoint)
  await abone.unsubscribe()
}

export async function denemeGonder(): Promise<void> {
  const { error } = await vt.functions.invoke('bildirim', { body: {} })
  if (error) throw error
}
