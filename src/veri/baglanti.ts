import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_ANAHTAR, SUPABASE_URL } from '../ayar'
import { girisBilgisi } from './kullaniciAdi'
import { saatliDepo, yenileyenFetch } from './oturum'

const ANAHTAR = 'ymm-oturum'
const jeton = () => {
  try {
    return (JSON.parse(localStorage.getItem(ANAHTAR) ?? 'null') as { access_token?: string } | null)?.access_token
  } catch {
    return undefined
  }
}
const depo = () => {
  try {
    return saatliDepo(localStorage)
  } catch {
    return undefined
  }
}

export const vt: SupabaseClient = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANAHTAR || 'yok', {
  auth: { storageKey: ANAHTAR, detectSessionInUrl: false, storage: depo() },
  global: { fetch: yenileyenFetch(jeton, async () => (await vt.auth.refreshSession()).data.session?.access_token) },
})

export interface Uye {
  kullanici: string
  ad: string
  rol: 'calisan' | 'takipci'
}

export type UyeSonucu = { uye: Uye } | { hata: 'yetkisiz' | 'baglanti' }

export async function uyeyiGetir(kullanici: string): Promise<UyeSonucu> {
  const { data, error } = await vt.from('uyeler').select('kullanici, ad, rol').eq('kullanici', kullanici).maybeSingle()
  if (error) return { hata: 'baglanti' }
  return data ? { uye: data as Uye } : { hata: 'yetkisiz' }
}

export async function girisYap(ad: string): Promise<string | null> {
  const { error } = await vt.auth.signInWithPassword(await girisBilgisi(ad))
  if (!error) return null
  if (error.code === 'invalid_credentials') return 'Bu kullanıcı adı tanınmadı. Yazımını kontrol et.'
  if (error.status === 429) return 'Çok fazla deneme oldu. Birkaç dakika bekleyip yeniden dene.'
  return 'Giriş yapılamadı. İnternet bağlantını kontrol edip yeniden dene.'
}
