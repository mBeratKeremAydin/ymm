import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANAHTAR, SUPABASE_URL } from '../ayar'

export const vt = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANAHTAR || 'yok', {
  auth: { storageKey: 'ymm-oturum', detectSessionInUrl: false },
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

export async function girisYap(eposta: string, sifre: string): Promise<string | null> {
  const { error } = await vt.auth.signInWithPassword({ email: eposta.trim(), password: sifre })
  if (!error) return null
  if (error.code === 'invalid_credentials') return 'E-posta ya da şifre yanlış.'
  if (error.status === 429) return 'Çok fazla deneme oldu. Birkaç dakika bekleyip yeniden dene.'
  return 'Giriş yapılamadı. İnternet bağlantını kontrol edip yeniden dene.'
}
