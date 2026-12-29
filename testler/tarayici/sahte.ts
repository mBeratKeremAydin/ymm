import type { BrowserContext, Page, WebSocketRoute } from '@playwright/test'
import { girisBilgisi } from '../../src/veri/kullaniciAdi'
import { bul, sade } from '../../src/veri/sade'
import { ornekIcerik, ornekPdf, type SahteIcerik } from './ornek'

export const KISILER = [
  { kullanici: '00000000-0000-4000-8000-000000000001', ad: 'Deneme', rol: 'calisan' },
  { kullanici: '22222222-2222-4222-8222-222222222222', ad: 'İkinci', rol: 'takipci' },
]
interface Satir { anahtar: string; deger: object; kullanici: string; zaman: string }
export const ortakKur = () => ({ satir: new Map<string, Satir>(), raporlar: new Map<string, Buffer>(), bagli: new Set<{ ws: WebSocketRoute; yolla: (s: Satir) => void }>() })
export type Ortak = ReturnType<typeof ortakKur>

/** Sunucunun yerine geçer; testler gerçek kayıtlara dokunmaz. */
export async function sahteSunucu(hedef: Page | BrowserContext, secenek: { uye?: boolean; icerik?: SahteIcerik; ortak?: Ortak; sira?: number } = {}) {
  const ortak = secenek.ortak ?? ortakKur()
  const KISI = KISILER[secenek.sira ?? 0]!.kullanici
  const icerik = secenek.icerik ?? ornekIcerik()
  const kayit = { abone: null as Record<string, string> | null, deneme: 0, arama: 0, inen: [] as string[], raporlar: ortak.raporlar, kapali: false, dolmus: false, yenileme: 0, icerik, ortak }
  const jeton = ['{"alg":"none"}', JSON.stringify({ sub: KISI, role: 'authenticated', exp: 4102444800 }), 'x'].map((p) => Buffer.from(p).toString('base64url')).join('.')
  const user = { id: KISI, aud: 'authenticated', email: 'deneme@ornek.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  // Gerçek sunucunun canlı bağlantısı gibi: kayıt değişince bağlı herkese gönderir.
  await hedef.routeWebSocket('wss://ornek.test/**', (ws) => {
    if (kayit.kapali) return void ws.close()
    ws.onMessage((ham) => {
      const m = JSON.parse(String(ham))
      const dizi = Array.isArray(m)
      const [katil, ref, konu, olay, yuk] = dizi ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload]
      const ver = (o: string, p: unknown, r: string | null = null) => ws.send(JSON.stringify(dizi ? [katil, r, konu, o, p] : { join_ref: katil, ref: r, topic: konu, event: o, payload: p }))
      if (olay === 'phx_join') {
        const pg = (yuk.config.postgres_changes as object[]).map((x, i) => ({ id: i + 1, ...x }))
        ver('phx_reply', { status: 'ok', response: { postgres_changes: pg } }, ref)
        ortak.bagli.add({ ws, yolla: (record) => !kayit.kapali && ver('postgres_changes', { ids: [1], data: { schema: 'public', table: 'kayit', type: 'UPDATE', commit_timestamp: record.zaman, errors: null, columns: [{ name: 'anahtar', type: 'text' }, { name: 'deger', type: 'jsonb' }, { name: 'kullanici', type: 'uuid' }, { name: 'zaman', type: 'timestamptz' }], record } }) })
      } else ver('phx_reply', { status: 'ok', response: {} }, ref)
    })
  })
  await hedef.route('https://ornek.test/**', async (r) => {
    const yol = new URL(r.request().url()).pathname
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const ver = (status: number, json: unknown) => r.fulfill({ status, json, headers: cors })
    if (kayit.kapali) return r.abort()
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (yol.endsWith('/token')) {
      if (new URL(r.request().url()).searchParams.get('grant_type') === 'refresh_token') {
        kayit.yenileme++
        kayit.dolmus = false
        return ver(200, { access_token: `${jeton}${kayit.yenileme}`, refresh_token: 'z', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user })
      }
      if (r.request().postDataJSON().password !== (await girisBilgisi('deneme1234')).password) return ver(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'x' })
      return ver(200, { access_token: jeton, refresh_token: 'y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user })
    }
    // Süresi dolan oturum: dosya sunucusu 400, veri sunucusu 401 verir.
    if (kayit.dolmus) return yol.includes('/storage/') ? ver(400, { statusCode: '403', error: 'Unauthorized', message: '"exp" claim timestamp check failed' }) : ver(401, { code: 'PGRST303', message: 'JWT expired' })
    if (yol.endsWith('/uyeler')) return ver(200, secenek.uye === false ? [] : new URL(r.request().url()).searchParams.has('kullanici') ? [KISILER.find((k) => k.kullanici === KISI)] : KISILER)
    if (yol.endsWith('/kayit')) return ver(200, [...ortak.satir.values()])
    if (yol.endsWith('/kayit_yaz')) {
      const g = r.request().postDataJSON()
      const an = Date.now() - g.once_ms
      const eski = ortak.satir.get(g.anahtar)
      if (eski && Date.parse(eski.zaman) > an) return ver(200, eski)
      const yeni = { anahtar: g.anahtar, deger: g.deger, kullanici: KISI, zaman: new Date(an).toISOString() }
      ortak.satir.set(g.anahtar, yeni)
      ortak.bagli.forEach((b) => b.yolla(yeni))
      return ver(200, yeni)
    }
    if (yol.endsWith('/rpc/ara')) {
      const g = r.request().postDataJSON()
      kayit.arama++
      const s = (g.sorgu as string).split(' & ').map((x) => x.replace(':*', ''))
      return ver(200, (icerik.ara ?? []).filter((x) => x.tur === g.tur_ && (!g.ders_ || x.ders === g.ders_) && (!g.yil_ || x.yil === g.yil_) && bul(sade(x.parca), s) >= 0).slice(0, g.sinir))
    }
    const tablo = /\/icerik_(gun|konu|genel)$/.exec(yol)?.[1] as 'gun' | 'konu' | 'genel' | undefined
    if (tablo) {
      const ad = new URL(r.request().url()).searchParams.get('ad')?.replace('eq.', '')
      return ver(200, tablo === 'genel' ? { veri: icerik.genel[ad!] } : icerik[tablo].map((veri) => ({ veri })))
    }
    const rapor = /\/raporlar\/(.+\.pdf)$/.exec(yol)?.[1]
    if (rapor && r.request().method() === 'POST') {
      if (ortak.raporlar.has(rapor)) return ver(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' })
      // Tarayıcı dosyayı form içinde yollar; PDF'in kendisi içinden ayrılır.
      const g = r.request().postDataBuffer() ?? Buffer.alloc(0)
      ortak.raporlar.set(rapor, g.subarray(Math.max(0, g.indexOf('%PDF')), g.lastIndexOf('%%EOF') + 5))
      return ver(200, { Key: rapor })
    }
    if (rapor) return ortak.raporlar.has(rapor) ? r.fulfill({ status: 200, body: ortak.raporlar.get(rapor)!, headers: { ...cors, 'content-type': 'application/pdf' } }) : ver(404, {})
    const dosya = /\/paketler\/(.+\.pdf)$/.exec(yol)?.[1]
    if (dosya) {
      kayit.inen.push(dosya)
      return r.fulfill({ status: 200, body: icerik.pdf?.(dosya) ?? ornekPdf(3), headers: { ...cors, 'content-type': 'application/pdf' } })
    }
    if (yol.endsWith('/abone_kaydet')) {
      kayit.abone = r.request().postDataJSON()
      return r.fulfill({ status: 204, headers: cors })
    }
    if (yol.endsWith('/bildirim_aboneligi') && r.request().method() === 'GET') return ver(200, kayit.abone ? [{ uc: kayit.abone.uc }] : [])
    if (yol.endsWith('/functions/v1/bildirim')) {
      kayit.deneme++
      return ver(202, { cihaz: 1 })
    }
    return r.fulfill({ status: 204, headers: cors })
  })
  return kayit
}

export async function gir(sayfa: Page, ad = 'Deneme 1234') {
  await sayfa.getByLabel('Kullanıcı adı').fill(ad)
  await sayfa.getByRole('button', { name: 'Giriş yap' }).click()
}
