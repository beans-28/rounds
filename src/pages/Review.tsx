import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, type Chunk, type Question, type QuestionStyle } from '../db'
import { GeminiError, generateQuestionSet } from '../lib/gemini'
import Quiz from '../components/Quiz'

const STYLES: { value: QuestionStyle; label: string; hint: string }[] = [
  { value: 'situational', label: 'Situational', hint: 'One patient case, several linked questions' },
  { value: 'multiple-choice', label: 'Multiple choice', hint: 'Independent questions' },
  { value: 'identification', label: 'Identification', hint: 'Type the term or value' },
  { value: 'true-false', label: 'True or false', hint: 'Quick concept checks' },
]

const PASSAGE_BUDGET = 9000 // characters of module text sent per request

/** Picks a random run of consecutive sections, up to the budget. */
function pickRandomRun(chunks: Chunk[]): Chunk[] {
  if (!chunks.length) return []
  const start = Math.floor(Math.random() * chunks.length)
  const run: Chunk[] = []
  let size = 0
  for (let i = start; i < chunks.length && size < PASSAGE_BUDGET; i++) {
    run.push(chunks[i])
    size += chunks[i].text.length
  }
  // If we started near the end, extend backwards.
  for (let i = start - 1; i >= 0 && size < PASSAGE_BUDGET * 0.6; i--) {
    run.unshift(chunks[i])
    size += chunks[i].text.length
  }
  return run
}

function joinPassages(chunks: Chunk[]) {
  let out = ''
  for (const c of chunks) {
    if (out.length + c.text.length > PASSAGE_BUDGET * 2) break
    out += (out ? '\n\n' : '') + c.text
  }
  return out
}

async function pickSavedQuestions(moduleId: number | 'all', count: number): Promise<Question[]> {
  const pool = (moduleId === 'all' ? await db.questions.toArray() : await db.questions.where('moduleId').equals(moduleId).toArray())
    .filter((q) => !q.reported)
  if (!pool.length) return []
  const attempts = await db.attempts.toArray()
  const seen = new Map<number, number>()
  attempts.forEach((a) => seen.set(a.questionId, (seen.get(a.questionId) ?? 0) + 1))

  // Group by set so situational cases stay together, favor less-practiced ones.
  const groups = new Map<string, Question[]>()
  pool.forEach((q) => {
    const k = q.setId ?? `q${q.id}`
    groups.set(k, [...(groups.get(k) ?? []), q])
  })
  const ordered = [...groups.values()]
    .map((g) => ({ g, score: g.reduce((s, q) => s + (seen.get(q.id!) ?? 0), 0) / g.length + Math.random() }))
    .sort((a, b) => a.score - b.score)

  const out: Question[] = []
  for (const { g } of ordered) {
    if (out.length >= count) break
    out.push(...g)
  }
  return out
}

export default function Review() {
  const [params] = useSearchParams()
  const modules = useLiveQuery(() => db.modules.orderBy('title').toArray(), [], [])
  const hasKey = useLiveQuery(async () => !!(await getSetting('geminiKey', '')), [], false)

  const [moduleId, setModuleId] = useState<number | null>(params.get('module') ? Number(params.get('module')) : null)
  const [style, setStyle] = useState<QuestionStyle>('situational')
  const [count, setCount] = useState(5)
  const [sectionMode, setSectionMode] = useState<'random' | 'choose'>('random')
  const [chosen, setChosen] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [quiz, setQuiz] = useState<Question[] | null>(null)

  useEffect(() => {
    if (moduleId === null && modules.length) setModuleId(modules[0].id!)
  }, [modules, moduleId])

  const chunks = useLiveQuery(
    () => (moduleId ? db.chunks.where('moduleId').equals(moduleId).sortBy('index') : Promise.resolve([] as Chunk[])),
    [moduleId],
    [],
  )
  const savedCount = useLiveQuery(
    () => (moduleId ? db.questions.where('moduleId').equals(moduleId).filter((q) => !q.reported).count() : Promise.resolve(0)),
    [moduleId],
    0,
  )
  const mod = useMemo(() => modules.find((m) => m.id === moduleId), [modules, moduleId])

  async function generate() {
    if (!mod) return
    const selected = sectionMode === 'random' ? pickRandomRun(chunks) : chunks.filter((c) => chosen.has(c.index))
    if (!selected.length) return setError('Pick at least one section.')
    setBusy(true)
    setError('')
    try {
      const set = await generateQuestionSet({
        moduleTitle: mod.title,
        subject: mod.subject,
        passages: joinPassages(selected),
        style,
        count,
      })
      const setId = crypto.randomUUID()
      const now = Date.now()
      const rows: Question[] = set.questions.map((g) => ({
        moduleId: mod.id,
        subject: mod.subject,
        topic: g.topic,
        style,
        scenario: set.scenario || undefined,
        setId,
        stem: g.stem,
        choices: style === 'identification' ? [] : g.choices,
        answer: g.answer.trim(),
        explanation: g.explanation,
        sourcePassage: g.sourceQuote,
        warnings: set.warnings.length ? set.warnings : undefined,
        source: 'gemini',
        createdAt: now,
      }))
      const ids = await db.questions.bulkAdd(rows, { allKeys: true })
      setQuiz(rows.map((r, i) => ({ ...r, id: ids[i] as number })))
    } catch (e) {
      setError(e instanceof GeminiError ? e.message : 'Something went wrong generating questions. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function practiceSaved(all: boolean) {
    const qs = await pickSavedQuestions(all ? 'all' : moduleId!, count)
    if (!qs.length) return setError('No saved questions yet. Generate some first.')
    setError('')
    setQuiz(qs)
  }

  if (quiz) return <Quiz questions={quiz} onExit={() => setQuiz(null)} onMore={hasKey ? () => { setQuiz(null); generate() } : undefined} />

  if (!modules.length)
    return (
      <div className="stack">
        <h1>Review</h1>
        <div className="card stack center">
          <p>Upload a module first, then come back to get quizzed on it.</p>
          <Link to="/library" className="btn primary">Go to Library</Link>
        </div>
      </div>
    )

  return (
    <div className="stack">
      <h1>Review</h1>

      <section className="card stack">
        <label className="field">
          <span>Module</span>
          <select value={moduleId ?? ''} onChange={(e) => { setModuleId(Number(e.target.value)); setChosen(new Set()) }}>
            {modules.map((m) => <option key={m.id} value={m.id}>{m.subject} · {m.title}</option>)}
          </select>
        </label>

        <div className="field">
          <span>Question style</span>
          <div className="options">
            {STYLES.map((s) => (
              <button key={s.value} className={`option ${style === s.value ? 'active' : ''}`} onClick={() => setStyle(s.value)}>
                <strong>{s.label}</strong>
                <span className="muted small">{s.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Number of questions</span>
          <div className="row">
            {[3, 5, 10].map((n) => (
              <button key={n} className={`btn ${count === n ? 'primary' : ''}`} onClick={() => setCount(n)}>{n}</button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Which part of the module?</span>
          <div className="row">
            <button className={`btn ${sectionMode === 'random' ? 'primary' : ''}`} onClick={() => setSectionMode('random')}>Surprise me</button>
            <button className={`btn ${sectionMode === 'choose' ? 'primary' : ''}`} onClick={() => setSectionMode('choose')}>Choose sections</button>
          </div>
          {sectionMode === 'choose' && (
            <div className="section-list">
              {chunks.map((c) => (
                <label key={c.id} className="check">
                  <input
                    type="checkbox"
                    checked={chosen.has(c.index)}
                    onChange={() => {
                      const next = new Set(chosen)
                      if (next.has(c.index)) next.delete(c.index)
                      else next.add(c.index)
                      setChosen(next)
                    }}
                  />
                  <span><span className="muted small">{c.index + 1}.</span> {c.heading}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {hasKey ? (
          <button className="btn primary big" disabled={busy || !mod} onClick={generate}>
            {busy ? 'Your CI is writing questions…' : '✨ Generate questions'}
          </button>
        ) : (
          <div className="card notice small">
            Add your free Gemini key in <Link to="/settings">Settings</Link> to generate new questions.
            You can still practice saved questions below.
          </div>
        )}
        {error && <p className="err">{error}</p>}
      </section>

      <section className="card stack">
        <h2>Practice saved questions</h2>
        <p className="muted small">Works offline. Questions you generated before are kept here.</p>
        <div className="row">
          <button className="btn" disabled={!savedCount} onClick={() => practiceSaved(false)}>This module ({savedCount})</button>
          <button className="btn" onClick={() => practiceSaved(true)}>All modules</button>
        </div>
      </section>
    </div>
  )
}
