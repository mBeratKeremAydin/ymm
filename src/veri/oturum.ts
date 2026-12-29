// Cihazın saati yanlışsa oturumun süresi yanlış hesaplanır: süresi dolmuş oturum geçerli sanılır, sunucu her isteği geri çevirir.

const oku = (metin: string | null) => {
  try {
    return JSON.parse(metin ?? '') as { access_token?: string; expires_in?: number; expires_at?: number }
  } catch {
    return null
  }
}

type Depo = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Yeni oturumun bitişini sunucunun değil cihazın saatine göre yazar. Aynı oturum yeniden yazılırken bitişi korunur. */
export function saatliDepo(depo: Depo): Depo {
  return {
    getItem: (a) => depo.getItem(a),
    removeItem: (a) => depo.removeItem(a),
    setItem: (a, metin) => {
      const yeni = oku(metin)
      if (yeni?.access_token && yeni.expires_in) {
        const eski = oku(depo.getItem(a))
        const bitis = eski?.access_token === yeni.access_token ? eski.expires_at : Math.round(Date.now() / 1000) + yeni.expires_in
        return depo.setItem(a, JSON.stringify({ ...yeni, expires_at: bitis }))
      }
      depo.setItem(a, metin)
    },
  }
}

/** Dosya sunucusu süresi dolan oturuma 401 yerine 400 ya da 403 verir. */
async function suresiDoldu(y: Response) {
  if (y.status === 401) return true
  if (y.status !== 400 && y.status !== 403) return false
  return /exp\W+claim|jwt expired|InvalidJWT/i.test(await y.clone().text().catch(() => ''))
}

/** Sunucu oturumu geri çevirirse yeniler ve isteği bir kez daha gönderir. Saat sonradan bozulsa da çalışır. */
export function yenileyenFetch(jetonAl: () => string | undefined, yenile: () => Promise<string | undefined>, ag: typeof fetch = (...a) => fetch(...a)): typeof fetch {
  let suren: Promise<string | undefined> | undefined
  return async (adres, ayar) => {
    const yanit = await ag(adres, ayar)
    const basliklar = new Headers(ayar?.headers)
    const eski = /^Bearer (.+)$/.exec(basliklar.get('authorization') ?? '')?.[1]
    const yol = String(adres instanceof Request ? adres.url : adres)
    if (yanit.ok || !eski || yol.includes('/auth/v1/') || ayar?.body instanceof ReadableStream || !(await suresiDoldu(yanit))) return yanit
    const sakli = jetonAl()
    // Çıkış yapılmışsa yenilenmez. Başka bir istek yenilediyse onunki kullanılır.
    if (!sakli) return yanit
    const jeton = sakli !== eski ? sakli : await (suren ??= yenile().catch(() => undefined).finally(() => (suren = undefined)))
    if (!jeton || jeton === eski) return yanit
    basliklar.set('authorization', `Bearer ${jeton}`)
    return ag(adres, { ...ayar, headers: basliklar })
  }
}

/** Sunucu yanıt verdiyse sorun internet değildir. */
export const hataYazisi = (ilk: string, e: unknown) =>
  `${ilk} ${(e as { status?: number } | undefined)?.status ? 'Sayfayı yenileyip yeniden dene. Yine olmazsa Ayarlar’dan çıkıp yeniden gir.' : 'İnternet bağlantını kontrol edip yeniden dene.'}`
