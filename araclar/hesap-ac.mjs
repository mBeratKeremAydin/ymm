// İki hesabı açar ve uygulamaya tanıtır: node araclar/hesap-ac.mjs
// Şifre ekranda görünmez, hiçbir yere yazılmaz. --dene: sorar ama hesap açmaz.
import { createInterface } from 'node:readline/promises'
import { yoneticiBaglan } from './anahtar.mjs'

const DENE = process.argv.includes('--dene')
if (!process.stdin.isTTY) {
  console.error('Bu araç yalnız terminalde, elle çalıştırılır.')
  process.exit(1)
}

async function sor(soru, uygun, uyari) {
  for (;;) {
    const r = createInterface({ input: process.stdin, output: process.stdout })
    const c = (await r.question(soru)).trim()
    r.close()
    if (uygun(c)) return c
    console.log(uyari)
  }
}

const gizliOku = (soru) =>
  new Promise((tamam) => {
    process.stdout.write(soru)
    const g = process.stdin
    let s = ''
    const al = (veri) => {
      for (const h of veri) {
        if (h === '\u0003') process.exit(1)
        if (h === '\r' || h === '\n') {
          g.off('data', al)
          g.setRawMode(false)
          g.pause()
          process.stdout.write('\n')
          return tamam(s)
        }
        if (h === '\b' || h === '\u007f') {
          if (s) process.stdout.write('\b \b')
          s = [...s].slice(0, -1).join('')
        } else if (h >= ' ') {
          s += h
          process.stdout.write('*')
        }
      }
    }
    g.setRawMode(true)
    g.setEncoding('utf8')
    g.on('data', al)
    g.resume()
  })

async function sifreAl() {
  for (;;) {
    const s = await gizliOku('  Şifre (en az 8 karakter): ')
    if (s.length < 8) console.log('  En az 8 karakter olmalı.')
    else if ((await gizliOku('  Şifre, bir daha: ')) === s) return s
    else console.log('  İki şifre aynı değil, yeniden yaz.')
  }
}

const vt = yoneticiBaglan()
const bak = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}
const acilan = []
for (const [baslik, rol] of [['Amcanın hesabı', 'calisan'], ['Senin hesabın', 'takipci']]) {
  if (bak(await vt.from('uyeler').select('ad').eq('rol', rol)).length) {
    console.log(`\n${baslik} zaten açık, geçiliyor.`)
    continue
  }
  console.log(`\n${baslik}`)
  const email = (await sor('  E-posta: ', (c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && !acilan.includes(c.toLowerCase()), '  Bu e-posta olmaz, kontrol et.')).toLowerCase()
  const ad = await sor('  Uygulamada görünecek ad: ', (c) => c.length > 0 && c.length <= 40, '  Bir ad yaz, en çok 40 karakter.')
  const password = await sifreAl()
  acilan.push(email)
  if (DENE) {
    console.log('  Deneme: hesap açılmadı.')
    continue
  }
  // email_confirm: onay postası beklenmez.
  const { user } = bak(await vt.auth.admin.createUser({ email, password, email_confirm: true }))
  const { error } = await vt.from('uyeler').insert({ kullanici: user.id, ad, rol })
  if (error) {
    // Yarım hesap kalmasın, araç yeniden çalıştırılabilsin.
    await vt.auth.admin.deleteUser(user.id)
    throw new Error(error.message)
  }
  console.log('  ✓ Hesap açıldı.')
}
console.log('\nBitti. Giriş: https://mberatkeremaydin.github.io/ymm/')
process.exit(0)
