// Buradaki değerler herkese açıktır. Gizli anahtarlar hiçbir zaman bu depoya girmez.
export const SURUM = __SURUM__
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_ANAHTAR = import.meta.env.VITE_SUPABASE_ANAHTAR ?? ''
export const VAPID_ACIK = import.meta.env.VITE_VAPID_ACIK ?? ''
export const BAGLI = Boolean(SUPABASE_URL && SUPABASE_ANAHTAR)
