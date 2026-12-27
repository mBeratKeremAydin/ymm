// Cihazdaki küçük saklama alanı. Açılamazsa (gizli pencere gibi) uygulama yine çalışır.
let vt: Promise<IDBDatabase> | undefined

const ac = () =>
  (vt ??= new Promise((tamam, olmadi) => {
    const i = indexedDB.open('ymm', 1)
    i.onupgradeneeded = () => i.result.createObjectStore('kayit')
    i.onsuccess = () => tamam(i.result)
    i.onerror = () => olmadi(i.error)
  }))

async function islem<T>(kip: IDBTransactionMode, is: (d: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const d = (await ac()).transaction('kayit', kip).objectStore('kayit')
    return await new Promise<T>((tamam, olmadi) => {
      const i = is(d)
      i.onsuccess = () => tamam(i.result)
      i.onerror = () => olmadi(i.error)
    })
  } catch {
    return undefined
  }
}

export const depoOku = <T>(ad: string) => islem<T>('readonly', (d) => d.get(ad) as IDBRequest<T>)
export const depoYaz = (ad: string, deger: unknown) => islem('readwrite', (d) => d.put(deger, ad))
export const depoBosalt = () => islem('readwrite', (d) => d.clear())
export const depoSil = (ad: string) => islem('readwrite', (d) => d.delete(ad))
/** Adı verilen önekle başlayan kayıtlar, öneksiz adlarıyla. */
export async function depoOnek<T>(onek: string): Promise<[string, T][]> {
  const aralik = IDBKeyRange.bound(onek, `${onek}\uffff`)
  const [adlar, degerler] = await Promise.all([islem('readonly', (d) => d.getAllKeys(aralik)), islem('readonly', (d) => d.getAll(aralik) as IDBRequest<T[]>)])
  if (!adlar || !degerler || adlar.length !== degerler.length) return []
  return adlar.map((a, i) => [String(a).slice(onek.length), degerler[i]!])
}
