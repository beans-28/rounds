import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, PNLE_PAPERS, SUBJECT_PRESETS } from '../db'
import { ACCEPTED, chunkText, cleanText, extractText, fileKind, ocrPdf } from '../lib/extract'

export function useSubjects() {
  const modules = useLiveQuery(() => db.modules.toArray(), [], [])
  return useMemo(() => {
    const set = new Set<string>(SUBJECT_PRESETS)
    modules.forEach((m) => set.add(m.subject))
    return [...set]
  }, [modules])
}

async function saveModule(opts: {
  title: string
  subject: string
  tags: string[]
  pnlePaper?: string
  file: File
  text: string
}) {
  const text = cleanText(opts.text)
  const chunks = chunkText(text)
  await db.transaction('rw', db.modules, db.chunks, async () => {
    const moduleId = await db.modules.add({
      title: opts.title,
      subject: opts.subject,
      tags: opts.tags,
      pnlePaper: opts.pnlePaper || undefined,
      fileName: opts.file.name,
      fileType: fileKind(opts.file.name) ?? 'txt',
      text,
      createdAt: Date.now(),
    })
    await db.chunks.bulkAdd(chunks.map((c, index) => ({ ...c, moduleId: moduleId as number, index })))
  })
  return chunks.length
}

function UploadPanel({ onDone }: { onDone: () => void }) {
  const subjects = useSubjects()
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState<string>(SUBJECT_PRESETS[0])
  const [tags, setTags] = useState('')
  const [pnlePaper, setPnlePaper] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [scanned, setScanned] = useState(false)

  function pick(f: File | undefined) {
    if (!f) return
    setFile(f)
    setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
    setError('')
    setScanned(false)
  }

  async function run(useOcr: boolean) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      let text: string
      if (useOcr) {
        text = await ocrPdf(file, setProgress)
      } else {
        const result = await extractText(file, setProgress)
        if (result.looksScanned) {
          setScanned(true)
          setBusy(false)
          setProgress('')
          return
        }
        text = result.text
      }
      if (text.replace(/\s/g, '').length < 100) throw new Error('Barely any text was found in this file.')
      setProgress('Saving…')
      await saveModule({
        title: title.trim() || file.name,
        subject: subject.trim() || 'Uncategorized',
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        pnlePaper,
        file,
        text,
      })
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong reading this file.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <section className="card stack">
      <h2>Add a module</h2>

      <div
        className="dropzone"
        onClick={() => fileInput.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          pick(e.dataTransfer.files[0])
        }}
      >
        {file ? <strong>{file.name}</strong> : <span>Tap to choose a file, or drop it here</span>}
        <span className="muted small">PDF, Word (.docx), PowerPoint (.pptx) or .txt</span>
        <input ref={fileInput} type="file" accept={ACCEPTED} hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      {file && (
        <>
          <label className="field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Subject</span>
            <input list="subject-list" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Maternal or NCM 112 Finals" />
            <datalist id="subject-list">
              {subjects.map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>
          <label className="field">
            <span>Tags <span className="muted small">(optional, comma-separated)</span></span>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. prelims, high-risk pregnancy" />
          </label>
          <label className="field">
            <span>PNLE paper <span className="muted small">(optional)</span></span>
            <select value={pnlePaper} onChange={(e) => setPnlePaper(e.target.value)}>
              <option value="">None</option>
              {PNLE_PAPERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>

          {scanned ? (
            <div className="card notice stack">
              <p>
                <strong>This looks like a scanned PDF</strong> (pictures of pages, no selectable text).
                The app can read it with text recognition. It's slower, about a few seconds per page.
              </p>
              <div className="row">
                <button className="btn primary" disabled={busy} onClick={() => run(true)}>Read with text recognition</button>
                <button className="btn" disabled={busy} onClick={() => setScanned(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button className="btn primary" disabled={busy} onClick={() => run(false)}>
              {busy ? 'Working…' : 'Add to library'}
            </button>
          )}
          {progress && <p className="muted small">{progress}</p>}
          {error && <p className="err">{error}</p>}
        </>
      )}
    </section>
  )
}

export default function Library() {
  const modules = useLiveQuery(() => db.modules.orderBy('createdAt').reverse().toArray(), [])
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState('All')

  const subjects = useMemo(() => ['All', ...new Set((modules ?? []).map((m) => m.subject))], [modules])
  const shown = (modules ?? []).filter((m) => filter === 'All' || m.subject === filter)

  return (
    <div className="stack">
      <div className="row spread">
        <h1>Library</h1>
        <button className="btn primary" onClick={() => setAdding((a) => !a)}>{adding ? 'Close' : '+ Add module'}</button>
      </div>

      {adding && <UploadPanel onDone={() => setAdding(false)} />}

      {modules && modules.length === 0 && !adding && (
        <div className="card stack center">
          <p>No modules yet.</p>
          <p className="muted small">Upload your handouts, Course Hero or Studocu files, or your own notes.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>Upload your first module</button>
        </div>
      )}

      {subjects.length > 2 && (
        <div className="chips">
          {subjects.map((s) => (
            <button key={s} className={`chip ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>{s}</button>
          ))}
        </div>
      )}

      <div className="stack tight">
        {shown.map((m) => (
          <Link key={m.id} to={`/library/${m.id}`} className="card list-item">
            <strong>{m.title}</strong>
            <span className="muted small">
              {m.subject}
              {m.pnlePaper ? ` · ${m.pnlePaper.split(' – ')[0]}` : ''}
              {m.tags.length ? ` · ${m.tags.join(', ')}` : ''}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
