// pdf.js yalnız gerektiğinde yüklenir.
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api'

export async function pdfAc(veri: Blob): Promise<PDFDocumentProxy> {
  const [pdfjs, isci] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = isci.default
  return pdfjs.getDocument({ data: await veri.arrayBuffer(), wasmUrl: `${import.meta.env.BASE_URL}pdf-coz/` }).promise
}

export function satirla(items: (TextItem | TextMarkedContent)[]): string[] {
  const satirlar: string[] = []
  let satir = ''
  let y: number | undefined
  let son = 0
  for (const i of items) {
    if (!('str' in i)) continue
    const [, , , boy, x, yeni] = i.transform as number[]
    if (y !== undefined && Math.abs(yeni! - y) > Math.max(2, Math.abs(boy!) * 0.5)) {
      satirlar.push(satir)
      satir = ''
    } else if (satir && i.str && x! - son > Math.abs(boy!) * 0.2 && !satir.endsWith(' ')) satir += ' '
    if (i.str) {
      y = yeni
      son = x! + i.width
    }
    satir += i.str
  }
  return [...satirlar, satir]
}

/** PDF'in yazıları, satır satır. Taranmış PDF'te boş döner. */
export async function pdfSatirlari(veri: Blob): Promise<{ sayfa: number; satirlar: string[] }> {
  const pdf = await pdfAc(veri)
  try {
    const satirlar: string[] = []
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent()
      satirlar.push(...satirla(items))
    }
    return { sayfa: pdf.numPages, satirlar }
  } finally {
    void pdf.loadingTask.destroy()
  }
}
