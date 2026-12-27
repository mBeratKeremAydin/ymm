import { kayitYaz, useKayitlar } from '../veri/kayit'
import { SORU_DURUMU, soruAnahtari, soruDurumu, type SoruDurumu } from '../veri/soru'

export function SoruIsareti({ id, ad }: { id: string; ad: string }) {
  const d = soruDurumu(useKayitlar(), id) ?? ''
  return (
    <select className="soru-isaret" data-d={d} aria-label={`${ad} durumu`} value={d} onChange={(e) => kayitYaz(soruAnahtari(id), { d: (e.target.value || null) as SoruDurumu | null })}>
      <option value="">İşaretle</option>
      {Object.entries(SORU_DURUMU).map(([x, y]) => <option key={x} value={x}>{y}</option>)}
    </select>
  )
}
