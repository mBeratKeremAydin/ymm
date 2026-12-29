import { afterEach, describe, expect, it, vi } from 'vitest'
import { hataYazisi, saatliDepo, yenileyenFetch } from '../../src/veri/oturum'

afterEach(() => void vi.useRealTimers())
const istek = (jeton: string, ek: RequestInit = {}) => ({ headers: { authorization: `Bearer ${jeton}` }, ...ek })
const jetonu = (a?: RequestInit) => new Headers(a?.headers).get('authorization')?.slice(7)
/** 'yeni' dışındaki her jetonu geri çeviren sunucu. */
const sunucu = (durum: number, govde = '') => vi.fn(async (_: unknown, a?: RequestInit) => (jetonu(a) === 'yeni' ? new Response('tamam') : new Response(govde, { status: durum })))

describe('saati yanlış cihaz', () => {
  it.each([-7, 7])('%i saat şaşan cihazda oturum bir saat geçerli sayılır', (kayma) => {
    const m = new Map<string, string>()
    const d = saatliDepo({ getItem: (a) => m.get(a) ?? null, setItem: (a, v) => void m.set(a, v), removeItem: (a) => void m.delete(a) })
    const gercek = Date.parse('2026-12-29T15:00:00Z') / 1000
    const cihaz = gercek + kayma * 3600
    vi.useFakeTimers({ now: cihaz * 1000 })
    const o = { access_token: 'a', expires_in: 3600, expires_at: gercek + 3600 }
    d.setItem('o', JSON.stringify(o))
    expect(JSON.parse(d.getItem('o')!).expires_at).toBe(cihaz + 3600)
    vi.setSystemTime((cihaz + 1800) * 1000)
    d.setItem('o', JSON.stringify(o))
    expect(JSON.parse(d.getItem('o')!).expires_at).toBe(cihaz + 3600)
    d.setItem('baska', 'düz yazı')
    expect(d.getItem('baska')).toBe('düz yazı')
  })
  it.each([[401, ''], [400, '{"statusCode":"403","error":"Unauthorized","message":"\\"exp\\" claim timestamp check failed"}']])('süresi dolan istek (%i) yenilenip aynı gövdeyle yeniden gider', async (durum, govde) => {
    const ag = sunucu(durum, govde)
    const yenile = vi.fn(async () => 'yeni')
    const f = yenileyenFetch(() => 'eski', yenile, ag as unknown as typeof fetch)
    const cevaplar = await Promise.all([f('https://x/storage/v1/a', istek('eski', { method: 'POST', body: 'veri' })), f('https://x/rest/v1/b', istek('eski'))])
    expect(cevaplar.map((c) => c.status)).toEqual([200, 200])
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(ag.mock.calls.filter(([, a]) => a?.body === 'veri')).toHaveLength(2)
  })
  it('yenilenemezse, başka hatada, girişte ve çıkıştan sonra yeniden denenmez', async () => {
    const dene = async (ag: ReturnType<typeof sunucu>, yol = '/rest/v1/a', jeton: string | undefined = 'eski', yenile = async (): Promise<string | undefined> => 'yeni') => {
      const c = await yenileyenFetch(() => jeton, yenile, ag as unknown as typeof fetch)(`https://x${yol}`, istek('eski'))
      return [c.status, ag.mock.calls.length]
    }
    expect(await dene(sunucu(401), undefined, undefined, async () => { throw new Error('ağ') })).toEqual([401, 1])
    expect(await dene(sunucu(400, '{"message":"başka"}'))).toEqual([400, 1])
    expect(await dene(sunucu(401), '/auth/v1/token')).toEqual([401, 1])
    const cikmis = sunucu(401)
    expect((await yenileyenFetch(() => undefined, async () => 'yeni', cikmis as unknown as typeof fetch)('https://x/rest/v1/a', istek('eski'))).status).toBe(401)
    expect(cikmis).toHaveBeenCalledTimes(1)
  })
  it('hata yazısı interneti yalnız yanıt gelmediyse suçlar', () => {
    expect(hataYazisi('Olmadı.', new TypeError('Failed to fetch'))).toContain('İnternet')
    expect(hataYazisi('Olmadı.', { status: 400 })).not.toContain('İnternet')
  })
})
