// Girişte yalnız kullanıcı adı yazılır. Sunucu e-posta ve şifre istediği için ikisi de addan hesaplanır.
// Adı bilen girer: ad kısa ve tahmin edilir olmamalı, depoya ya da siteye yazılmamalı.
// araclar/hesap-ac.mjs de bunu kullanır.
import { sade } from './sade.ts'

/** Büyük-küçük harf, Türkçe harf, boşluk ve noktalama fark etmez. */
export const adSade = (ad: string) => sade(ad.normalize('NFKC')).replace(/ /g, '')
export const adUygun = (ad: string) => adSade(ad).length >= 6 && /\d/.test(adSade(ad)) && /[a-z]/.test(adSade(ad))

const ozet = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function girisBilgisi(ad: string) {
  const a = adSade(ad)
  return { email: `${(await ozet(`ymm-kimlik:${a}`)).slice(0, 32)}@ymm.invalid`, password: await ozet(`ymm-giris:${a}`) }
}
