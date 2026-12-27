import type { AsyncZippable } from 'fflate'
import type { Kayitlar } from './kayit'
import { raporGetir } from './paket'
import { raporlar } from './rapor'

/** Bütün kayıtlar ve rapor PDF'leri tek dosyada. Ders dosyaları girmez, onların aslı ayrıca duruyor. */
export async function yedekHazirla(k: Kayitlar, tarih: string, ilerle: (n: number) => void): Promise<File> {
  const { strToU8, zip } = await import('fflate')
  const liste = raporlar(k)
  const icerik: AsyncZippable = {
    'kayitlar.json': strToU8(JSON.stringify({ bicim: 1, alindi: new Date().toISOString(), kisiler: k.kisiler, kayitlar: Object.values(k.satir), gonderilmemis: k.bekleyen }, null, 1)),
  }
  for (const [n, r] of liste.entries()) {
    icerik[`raporlar/${r.gun} ${r.id}.pdf`] = [new Uint8Array(await (await raporGetir(r.gun, r.id)).arrayBuffer()), { level: 0 }]
    ilerle(n + 1)
  }
  const veri = await new Promise<Uint8Array>((tamam, olmadi) => zip(icerik, (h, d) => (h ? olmadi(h) : tamam(d))))
  return new File([veri as Uint8Array<ArrayBuffer>], `YMM yedek ${tarih}.zip`, { type: 'application/zip' })
}
