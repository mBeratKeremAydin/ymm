import { useState, type FormEvent } from 'react'
import { girisYap } from '../veri/baglanti'

export function Giris() {
  const [eposta, setEposta] = useState('')
  const [sifre, setSifre] = useState('')
  const [goster, setGoster] = useState(false)
  const [hata, setHata] = useState('')
  const [bekle, setBekle] = useState(false)

  async function gonder(e: FormEvent) {
    e.preventDefault()
    setBekle(true)
    setHata('')
    setHata((await girisYap(eposta, sifre)) ?? '')
    setBekle(false)
  }

  return (
    <form onSubmit={(e) => void gonder(e)}>
      <label htmlFor="eposta">E-posta</label>
      <input id="eposta" type="email" autoComplete="username" inputMode="email" required value={eposta} onChange={(e) => setEposta(e.target.value)} />
      <label htmlFor="sifre">Şifre</label>
      <input id="sifre" type={goster ? 'text' : 'password'} autoComplete="current-password" required value={sifre} onChange={(e) => setSifre(e.target.value)} />
      <label className="secim">
        <input type="checkbox" checked={goster} onChange={(e) => setGoster(e.target.checked)} /> Şifreyi göster
      </label>
      {hata && <p role="alert">{hata}</p>}
      <button disabled={bekle}>{bekle ? 'Giriliyor…' : 'Giriş yap'}</button>
    </form>
  )
}
