import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { DERLEME } from './hazirla'

const TUR: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
}

/** Siteyi /ymm/ altında yayınlar; `surum` değişince yeni sürüm çıkmış gibi olur. */
export async function sunucuAc() {
  const s = { surum: 'deneme-1', adres: '', kapat: () => new Promise<void>((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()) }) }
  const sunucu = createServer((istek, yanit) => {
    const yol = new URL(istek.url!, 'http://x').pathname.replace(/^\/ymm\//, '') || 'index.html'
    readFile(join(DERLEME, s.surum, yol)).then(
      (v) => yanit.writeHead(200, { 'content-type': TUR[extname(yol)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(v),
      () => yanit.writeHead(404).end(),
    )
  })
  await new Promise<void>((r) => sunucu.listen(0, 'localhost', r))
  s.adres = `http://localhost:${(sunucu.address() as AddressInfo).port}/ymm/`
  return s
}
