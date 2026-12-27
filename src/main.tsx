import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Uygulama } from './Uygulama'
import { guncellemeyiBaslat } from './veri/guncelle'
import './stil.css'

createRoot(document.getElementById('kok')!).render(
  <StrictMode>
    <Uygulama />
  </StrictMode>,
)
void guncellemeyiBaslat()
