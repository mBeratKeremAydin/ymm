// Bildirim gönderir. Zamanlayıcı çağırınca vakti gelenleri, kişi çağırınca kendi cihazlarına deneme bildirimini.
// kural.js, src/veri/hatirlatma.ts dosyasından derlenir: node araclar/bildirim-yayinla.mjs
import { createClient } from 'npm:@supabase/supabase-js@2'
import * as webpush from 'npm:web-push@4'
import { tur } from './kural.js'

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

/** En az bir cihaza ulaştıysa true döner. */
async function gonder(aboneler: Abone[], icerik: Record<string, string>, omur: number): Promise<boolean> {
  const sonuc = await Promise.all(
    aboneler.map(async (a) => {
      try {
        await webpush.sendNotification(
          { endpoint: a.uc, keys: { p256dh: a.p256dh, auth: a.gizli } },
          JSON.stringify(icerik),
          { TTL: omur, urgency: 'high' },
        )
        await yonetici.from('bildirim_aboneligi').update({ son_basari: new Date().toISOString() }).eq('uc', a.uc)
        return true
      } catch (e) {
        const kod = (e as { statusCode?: number }).statusCode
        // Uygulama silinmiş ya da izin kaldırılmış. Yeni kaydolan cihaz ilk dakikalarda
        // yanlışlıkla bu yanıtı alabildiği için hemen silinmez.
        const yeni = Date.now() - Date.parse(a.olusma) < YENI
        if ((kod === 404 || kod === 410) && !yeni) await yonetici.from('bildirim_aboneligi').delete().eq('uc', a.uc)
        console.error('gönderilemedi', new URL(a.uc).host, kod ?? (e as Error).message)
        return false
      }
    }),
  )
  return sonuc.some(Boolean)
}

/** Hata varsa tur yarıda kalır, zamanlayıcı beş dakika sonra yeniden dener. */
async function al<T>(sorgu: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await sorgu
  if (error || data === null) throw new Error(error?.message ?? 'boş yanıt')
  return data
}

interface Satir { anahtar: string; kullanici: string; zaman: string; deger: Record<string, unknown> }

async function zamanlayiciTuru(): Promise<number> {
  const aboneler = await al(yonetici.from('bildirim_aboneligi').select('uc, p256dh, gizli, olusma, kullanici')) as (Abone & { kullanici: string })[]
  const kayit = (kalip: string) => al(yonetici.from('kayit').select('anahtar, kullanici, zaman, deger').like('anahtar', kalip))
  return tur({
    cihazli: async () => new Set(aboneler.map((a) => a.kullanici)),
    async oku() {
      const [gunler, program, kisiler, raporlar, ...kayitlar] = await Promise.all([
        al(yonetici.from('icerik_gun').select('tarih, tur, ders, bitis:veri->bitis, etiket:veri->etiket, tur_no:veri->tur_no, konular:veri->konular').order('tarih')),
        al(yonetici.from('icerik_genel').select('veri').eq('ad', 'program').single()),
        al(yonetici.from('uyeler').select('kullanici, ad, rol')),
        // Raporun içi uzun olabilir, yalnız gereken iki alan alınır.
        al(yonetici.from('kayit').select('anahtar, kullanici, zaman, kim:deger->kim, sil:deger->sil').like('anahtar', 'rapor:%')),
        ...['plan:%', 'ayar:%', 'tekrar:%', 'tarih:%', 'adim:%:rapor', 'adim:%:tekrar'].map(kayit),
      ])
      const bos = { dosyalar: [], kaynaklar: [], sorular: [], kurs_sorulari: [] }
      const satirlar = [...kayitlar.flat(), ...raporlar.map(({ kim, sil, ...r }) => ({ ...r, deger: { kim, sil } }))] as Satir[]
      return {
        asil: { program: program.veri, konular: {}, gunler: gunler.map((g) => ({ ...bos, ...g, id: g.tarih, bitis: g.bitis ?? undefined, konular: g.konular ?? [] })) },
        kayitlar: { satir: Object.fromEntries(satirlar.map((s) => [s.anahtar, s])), bekleyen: {}, kisiler: {} },
        kisiler,
      }
    },
    async ayir(anahtar: string, kullanici: string) {
      const yeni = await al(yonetici.from('bildirim_kaydi').upsert({ anahtar, kullanici }, { onConflict: 'anahtar,kullanici', ignoreDuplicates: true }).select('anahtar'))
      return yeni.length > 0
    },
    async birak(anahtar: string, kullanici: string) {
      await yonetici.from('bildirim_kaydi').delete().eq('anahtar', anahtar).eq('kullanici', kullanici)
    },
    gonder: (kullanici: string, icerik: Record<string, string>, omur: number) => gonder(aboneler.filter((a) => a.kullanici === kullanici), icerik, omur),
  }, new Date())
}

Deno.serve(async (istek) => {
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: baslik })
  if (istek.method !== 'POST') return yanit(405, { hata: 'yontem' })

  const zamanlayici = istek.headers.get('x-zamanlayici')
  if (zamanlayici) {
    const { data: gecerli } = await yonetici.rpc('zamanlayici_mi', { anahtar: zamanlayici })
    if (gecerli !== true) return yanit(401, { hata: 'giris' })
    try {
      return yanit(200, { giden: await zamanlayiciTuru() })
    } catch (e) {
      console.error('tur yapılamadı', (e as Error).message)
      return yanit(500, { hata: 'veri' })
    }
  }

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
