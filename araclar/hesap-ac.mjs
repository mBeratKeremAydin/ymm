// İki hesabı açar ve uygulamaya tanıtır: node araclar/hesap-ac.mjs
// Girişte yalnız kullanıcı adı yazılır, şifre yoktur. --dene: sorar ama hesap açmaz.
import { createInterface } from 'node:readline/promises'
import { adSade, adUygun, girisBilgisi } from '../src/veri/kullaniciAdi.ts'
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
  const giris = await sor('  Kullanıcı adı: ', (c) => adUygun(c) && !acilan.includes(adSade(c)), '  En az 6 karakter olsun, içinde harf ve rakam bulunsun. İki hesabınki farklı olsun.')
  const ad = await sor('  Ekranda görünecek ad: ', (c) => c.length > 0 && c.length <= 40, '  Bir ad yaz, en çok 40 karakter.')
  acilan.push(adSade(giris))
  if (DENE) {
    console.log('  Deneme: hesap açılmadı.')
    continue
  }
  const { user } = bak(await vt.auth.admin.createUser({ ...(await girisBilgisi(giris)), email_confirm: true }))
  const { error } = await vt.from('uyeler').insert({ kullanici: user.id, ad, rol })
  if (error) {
    // Yarım hesap kalmasın, araç yeniden çalıştırılabilsin.
    await vt.auth.admin.deleteUser(user.id)
    throw new Error(error.message)
  }
  console.log('  ✓ Hesap açıldı, girişte yalnız kullanıcı adı yazılacak.')
}
console.log('\nBitti. Giriş: https://mberatkeremaydin.github.io/ymm/')
process.exit(0)
