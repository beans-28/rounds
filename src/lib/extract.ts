// Turns uploaded files into plain text, entirely on the device.
// Heavy libraries are loaded only when needed, so the app stays fast.

export type Progress = (message: string) => void

export interface Extracted {
  text: string
  /** True when a PDF had almost no selectable text, i.e. it is probably scanned. */
  looksScanned: boolean
}

export const ACCEPTED = '.pdf,.docx,.pptx,.txt,.md'

export function fileKind(name: string): 'pdf' | 'docx' | 'pptx' | 'txt' | null {
  const ext = name.toLowerCase().split('.').pop()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'docx') return 'docx'
  if (ext === 'pptx') return 'pptx'
  if (ext === 'txt' || ext === 'md') return 'txt'
  return null
}

export async function extractText(file: File, onProgress: Progress = () => {}): Promise<Extracted> {
  const kind = fileKind(file.name)
  switch (kind) {
    case 'pdf':
      return extractPdf(file, onProgress)
    case 'docx':
      return { text: await extractDocx(file), looksScanned: false }
    case 'pptx':
      return { text: await extractPptx(file), looksScanned: false }
    case 'txt':
      return { text: await file.text(), looksScanned: false }
    default:
      throw new Error('Unsupported file. Use PDF, Word (.docx), PowerPoint (.pptx) or .txt. Old .doc/.ppt files must be re-saved in the newer format.')
  }
}

async function loadPdf(file: File) {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
}

async function extractPdf(file: File, onProgress: Progress): Promise<Extracted> {
  const pdf = await loadPdf(file)
  const pages: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress(`Reading page ${i} of ${pdf.numPages}…`)
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    let line = ''
    const lines: string[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      line += item.str
      if (item.hasEOL) {
        lines.push(line)
        line = ''
      }
    }
    if (line) lines.push(line)
    pages.push(lines.join('\n'))
  }
  const text = pages.join('\n\n')
  const charsPerPage = text.replace(/\s/g, '').length / Math.max(pdf.numPages, 1)
  return { text, looksScanned: charsPerPage < 40 }
}

/** OCR for scanned PDFs. Slow (several seconds per page) but works on-device. */
export async function ocrPdf(file: File, onProgress: Progress = () => {}): Promise<string> {
  const pdf = await loadPdf(file)
  const { createWorker } = await import('tesseract.js')
  onProgress('Loading text recognition (first time needs internet)…')
  const worker = await createWorker('eng')
  const pages: string[] = []
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress(`Recognizing page ${i} of ${pdf.numPages}…`)
      const page = await pdf.getPage(i)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      const { data } = await worker.recognize(canvas)
      pages.push(data.text)
    }
  } finally {
    await worker.terminate()
  }
  return pages.join('\n\n')
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value
}

async function extractPptx(file: File): Promise<string> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => slideNum(a) - slideNum(b))

  const parser = new DOMParser()
  const slides: string[] = []
  for (const path of slidePaths) {
    const xml = await zip.file(path)!.async('string')
    const doc = parser.parseFromString(xml, 'application/xml')
    const paras = Array.from(doc.getElementsByTagName('a:p'))
      .map((p) => Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent ?? '').join(''))
      .filter((s) => s.trim())
    if (paras.length) slides.push(`Slide ${slideNum(path)}\n${paras.join('\n')}`)
  }
  return slides.join('\n\n')
}

function slideNum(path: string) {
  return Number(path.match(/slide(\d+)\.xml$/)?.[1] ?? 0)
}

/** Light cleanup: trims lines, collapses blank runs and hyphenated line breaks. */
export function cleanText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export interface ChunkDraft {
  heading?: string
  text: string
}

/**
 * Splits a module into sections of roughly `target` characters on paragraph
 * boundaries. Each section's heading is its first short line, for the picker.
 */
export function chunkText(text: string, target = 2000): ChunkDraft[] {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const chunks: ChunkDraft[] = []
  let current: string[] = []
  let size = 0

  const flush = () => {
    if (!current.length) return
    const body = current.join('\n\n')
    chunks.push({ heading: guessHeading(body), text: body })
    current = []
    size = 0
  }

  for (const p of paras) {
    if (size + p.length > target && size > target * 0.4) flush()
    // Very long paragraphs get split by line.
    if (p.length > target * 1.5) {
      for (const line of p.split('\n')) {
        if (size + line.length > target) flush()
        current.push(line)
        size += line.length
      }
      continue
    }
    current.push(p)
    size += p.length
  }
  flush()
  return chunks
}

function guessHeading(body: string): string {
  const first = body.split('\n').find((l) => l.trim()) ?? ''
  const h = first.length <= 80 ? first : first.slice(0, 77) + '…'
  return h.trim()
}
