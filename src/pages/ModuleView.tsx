import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, PNLE_PAPERS } from '../db'
import { useSubjects } from './Library'

export default function ModuleView() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const subjects = useSubjects()
  const mod = useLiveQuery(() => db.modules.get(id), [id])
  const chunks = useLiveQuery(() => db.chunks.where('moduleId').equals(id).sortBy('index'), [id], [])
  const qCount = useLiveQuery(() => db.questions.where('moduleId').equals(id).count(), [id], 0)
  const [editing, setEditing] = useState(false)

  if (mod === undefined) return <p className="muted">Loading…</p>
  if (mod === null) return <p>Module not found. <Link to="/library">Back to library</Link></p>

  async function remove() {
    if (!confirm(`Delete "${mod!.title}"? Its saved questions will be deleted too.`)) return
    await db.transaction('rw', db.modules, db.chunks, db.questions, async () => {
      await db.chunks.where('moduleId').equals(id).delete()
      await db.questions.where('moduleId').equals(id).delete()
      await db.modules.delete(id)
    })
    navigate('/library')
  }

  return (
    <div className="stack">
      <Link to="/library" className="muted small">← Library</Link>
      <div className="stack tight">
        <h1>{mod.title}</h1>
        <p className="muted small">
          {mod.subject} · {chunks.length} sections · {qCount} saved questions · {mod.fileName}
        </p>
      </div>

      <div className="row">
        <Link to={`/review?module=${id}`} className="btn primary">🩺 Review this module</Link>
        <button className="btn" onClick={() => setEditing((e) => !e)}>Edit details</button>
        <button className="btn danger" onClick={remove}>Delete</button>
      </div>

      {editing && (
        <section className="card stack">
          <label className="field">
            <span>Title</span>
            <input defaultValue={mod.title} onBlur={(e) => db.modules.update(id, { title: e.target.value.trim() || mod.title })} />
          </label>
          <label className="field">
            <span>Subject</span>
            <input list="subject-list-edit" defaultValue={mod.subject} onBlur={(e) => db.modules.update(id, { subject: e.target.value.trim() || mod.subject })} />
            <datalist id="subject-list-edit">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <label className="field">
            <span>Tags</span>
            <input defaultValue={mod.tags.join(', ')} onBlur={(e) => db.modules.update(id, { tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
          </label>
          <label className="field">
            <span>PNLE paper</span>
            <select defaultValue={mod.pnlePaper ?? ''} onChange={(e) => db.modules.update(id, { pnlePaper: e.target.value || undefined })}>
              <option value="">None</option>
              {PNLE_PAPERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <button className="btn" onClick={() => setEditing(false)}>Done</button>
        </section>
      )}

      <div className="card notice small">
        Modules from Course Hero or Studocu are uploaded by other students and can be outdated or wrong.
        Double-check anything that seems off against a textbook or your CI.
      </div>

      <div className="stack tight">
        {chunks.map((c) => (
          <details key={c.id} className="card section">
            <summary>
              <span className="muted small">Section {c.index + 1}</span> {c.heading}
            </summary>
            <div className="reader">{c.text}</div>
          </details>
        ))}
      </div>
    </div>
  )
}
