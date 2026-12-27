// Gizli anahtarı oturum açılmış Supabase aracından alır; ekrana ya da dosyaya yazmaz.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const kok = resolve(import.meta.dirname, '..')

export function yoneticiBaglan() {
  const proje = readFileSync(join(kok, 'supabase/.temp/project-ref'), 'utf8').trim()
  const cikti = execFileSync('npx supabase projects api-keys --reveal -o json --project-ref ' + proje, { cwd: kok, shell: true, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  const o = JSON.parse(cikti)
  const liste = Array.isArray(o) ? o : (o.api_keys ?? o.keys)
  const gizli = liste.find((k) => k.type === 'secret')?.api_key
  if (!gizli || /[*·•]/.test(gizli)) throw new Error('Gizli anahtar alınamadı.')
  return createClient(`https://${proje}.supabase.co`, gizli, { auth: { persistSession: false } })
}
