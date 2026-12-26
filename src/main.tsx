import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Kurulum } from './ekranlar/Kurulum'
import { guncellemeyiBaslat } from './veri/guncelle'
import './stil.css'

createRoot(document.getElementById('kok')!).render(
  <StrictMode>
    <Kurulum />
  </StrictMode>,
)
void guncellemeyiBaslat()
