// Bildirim kurallarını uygulamanın kodundan derler, sunucu işlevini yayınlar ve adresini zamanlayıcıya tanıtır.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { rolldown } from 'rolldown'

const d = await rolldown({ input: 'src/veri/hatirlatma.ts', platform: 'neutral' })
await d.write({ file: 'supabase/functions/bildirim/kural.js', format: 'esm', exports: 'named' })
await d.close()
if (process.argv.includes('--derle')) process.exit()

const supabase = (...a) => execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', ...a], { stdio: ['ignore', 'pipe', 'inherit'] }).toString()
supabase('functions', 'deploy', 'bildirim', '--use-api', '--no-verify-jwt', '--yes')
const adres = `https://${readFileSync('supabase/.temp/project-ref', 'utf8').trim()}.supabase.co/functions/v1/bildirim`
supabase('db', 'query', '--remote', '--yes', `do $$ begin
  if not exists (select 1 from vault.secrets where name = 'bildirim_adresi') then perform vault.create_secret('${adres}', 'bildirim_adresi'); end if;
end $$`)
console.log('Bildirim işlevi yayınlandı.')
