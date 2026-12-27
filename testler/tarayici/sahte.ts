import type { BrowserContext, Page } from '@playwright/test'
import { ornekIcerik, ornekPdf, type SahteIcerik } from './ornek'

const KISI = '00000000-0000-4000-8000-000000000001'

/** Sunucunun yerine geçer; testler gerçek kayıtlara dokunmaz. */
export async function sahteSunucu(hedef: Page | BrowserContext, secenek: { uye?: boolean; icerik?: SahteIcerik } = {}) {
  const icerik = secenek.icerik ?? ornekIcerik()
  const kayit = { abone: null as Record<string, string> | null, deneme: 0, inen: [] as string[], kapali: false, icerik }
  const jeton = ['{"alg":"none"}', JSON.stringify({ sub: KISI, role: 'authenticated', exp: 4102444800 }), 'x'].map((p) => Buffer.from(p).toString('base64url')).join('.')
  const user = { id: KISI, aud: 'authenticated', email: 'deneme@ornek.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  await hedef.route('https://ornek.test/**', async (r) => {
    const yol = new URL(r.request().url()).pathname
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const ver = (status: number, json: unknown) => r.fulfill({ status, json, headers: cors })
    if (kayit.kapali) return r.abort()
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (yol.endsWith('/token')) {
      if (r.request().postDataJSON().password !== 'dogru-sifre') return ver(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'x' })
      return ver(200, { access_token: jeton, refresh_token: 'y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user })
    }
    if (yol.endsWith('/uyeler')) return ver(200, secenek.uye === false ? [] : [{ kullanici: KISI, ad: 'Deneme', rol: 'calisan' }])
    const tablo = /\/icerik_(gun|konu|genel)$/.exec(yol)?.[1] as 'gun' | 'konu' | 'genel' | undefined
    if (tablo) {
      const ad = new URL(r.request().url()).searchParams.get('ad')?.replace('eq.', '')
      return ver(200, tablo === 'genel' ? { veri: icerik.genel[ad!] } : icerik[tablo].map((veri) => ({ veri })))
    }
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

export async function gir(sayfa: Page, sifre = 'dogru-sifre') {
  await sayfa.getByLabel('E-posta').fill('deneme@ornek.test')
  await sayfa.getByLabel('Şifre', { exact: true }).fill(sifre)
  await sayfa.getByRole('button', { name: 'Giriş yap' }).click()
}
