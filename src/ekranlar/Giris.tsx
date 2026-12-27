import { useState, type FormEvent } from 'react'
import { girisYap } from '../veri/baglanti'

export function Giris() {
  const [ad, setAd] = useState('')
  const [hata, setHata] = useState('')
  const [bekle, setBekle] = useState(false)

  async function gonder(e: FormEvent) {
    e.preventDefault()
    setBekle(true)
    setHata('')
    setHata((await girisYap(ad)) ?? '')
    setBekle(false)
  }

  return (
    <form onSubmit={(e) => void gonder(e)}>
      <label htmlFor="ad">Kullanıcı adı</label>
      <input id="ad" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={ad} onChange={(e) => setAd(e.target.value)} />
      {hata && <p role="alert">{hata}</p>}
      <button disabled={bekle}>{bekle ? 'Giriliyor…' : 'Giriş yap'}</button>
    </form>
  )
}
