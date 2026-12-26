// Paketleri OneDrive dışında kurar ve buraya bağlar.
// Yeni paket: node araclar/kur.mjs paket-adi [-D]   |   Var olanlar: node araclar/kur.mjs
import { copyFileSync, existsSync, lstatSync, mkdirSync, rmdirSync, symlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { execSync } from 'node:child_process'

const kok = resolve(import.meta.dirname, '..')
const dis = join(homedir(), 'ymm-paketler')
mkdirSync(dis, { recursive: true })
const kopyala = (a, b) => ['package.json', 'package-lock.json'].forEach((d) => existsSync(join(a, d)) && copyFileSync(join(a, d), join(b, d)))

kopyala(kok, dis)
const ek = process.argv.slice(2)
execSync(ek.length ? `npm install ${ek.join(' ')}` : 'npm ci', { cwd: dis, stdio: 'inherit' })
kopyala(dis, kok)

const bag = join(kok, 'node_modules')
if (existsSync(bag)) {
  if (!lstatSync(bag).isSymbolicLink()) throw new Error('node_modules gerçek bir klasör, önce onu kaldırın.')
  rmdirSync(bag)
}
symlinkSync(join(dis, 'node_modules'), bag, 'junction')
console.log('Paketler hazır:', dis)
