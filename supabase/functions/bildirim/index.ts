// Bildirim gönderir. Şimdilik yalnız kişinin kendi cihazlarına deneme bildirimi.
import { createClient } from 'npm:@supabase/supabase-js@2'
import * as webpush from 'npm:web-push@4'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const SITE = 'https://mberatkeremaydin.github.io'
const BEKLE = 15_000

const yonetici = createClient(
  Deno.env.get('SUPABASE_URL')!,
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'],
  { auth: { persistSession: false, autoRefreshToken: false } },
)
webpush.setVapidDetails(`${SITE}/ymm/`, Deno.env.get('VAPID_ACIK')!, Deno.env.get('VAPID_GIZLI')!)

const baslik = {
  'access-control-allow-origin': SITE,
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST',
  vary: 'origin',
}
const yanit = (durum: number, govde: unknown) => Response.json(govde, { status: durum, headers: baslik })

interface Abone { uc: string; p256dh: string; gizli: string; olusma: string }

const YENI = 60 * 60_000

async function gonder(aboneler: Abone[], icerik: Record<string, string>, omur: number) {
  await Promise.all(
    aboneler.map(async (a) => {
      try {
        await webpush.sendNotification(
          { endpoint: a.uc, keys: { p256dh: a.p256dh, auth: a.gizli } },
          JSON.stringify(icerik),
          { TTL: omur, urgency: 'high' },
        )
        await yonetici.from('bildirim_aboneligi').update({ son_basari: new Date().toISOString() }).eq('uc', a.uc)
      } catch (e) {
        const kod = (e as { statusCode?: number }).statusCode
        // Uygulama silinmiş ya da izin kaldırılmış. Yeni kaydolan cihaz ilk dakikalarda
        // yanlışlıkla bu yanıtı alabildiği için hemen silinmez.
        const yeni = Date.now() - Date.parse(a.olusma) < YENI
        if ((kod === 404 || kod === 410) && !yeni) await yonetici.from('bildirim_aboneligi').delete().eq('uc', a.uc)
        console.error('gönderilemedi', new URL(a.uc).host, kod ?? (e as Error).message)
      }
    }),
  )
}

Deno.serve(async (istek) => {
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: baslik })
  if (istek.method !== 'POST') return yanit(405, { hata: 'yontem' })

  const jeton = istek.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!jeton) return yanit(401, { hata: 'giris' })
  const { data } = await yonetici.auth.getUser(jeton)
  if (!data.user) return yanit(401, { hata: 'giris' })

  // Üye olmayanın aboneliği olamaz, bu yüzden ayrıca üyelik sorulmaz.
  const { data: aboneler, error } = await yonetici
    .from('bildirim_aboneligi')
    .select('uc, p256dh, gizli, olusma')
    .eq('kullanici', data.user.id)
  if (error) return yanit(500, { hata: 'veri' })
  if (!aboneler.length) return yanit(404, { hata: 'cihaz-yok' })

  // Kişi bu sürede uygulamayı kapatır, böylece kapalıyken de geldiği görülür.
  EdgeRuntime.waitUntil(
    new Promise((r) => setTimeout(r, BEKLE)).then(() =>
      gonder(aboneler, { baslik: 'Deneme bildirimi', metin: 'Bildirimler bu cihazda çalışıyor.', adres: '', etiket: 'deneme' }, 600),
    ),
  )
  return yanit(202, { cihaz: aboneler.length })
})
