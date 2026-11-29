import { useEffect, useRef, useState } from 'react'
import { db, type Question } from '../db'

interface Result {
  question: Question
  correct: boolean
}

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export default function Quiz({ questions, onExit, onMore }: {
  questions: Question[]
  onExit: () => void
  onMore?: () => void
}) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [selfGrade, setSelfGrade] = useState<boolean | null>(null)
  const [results, setResults] = useState<Result[]>([])
  const [reported, setReported] = useState(false)
  const startedAt = useRef(Date.now())

  const q = questions[i]
  const done = i >= questions.length
  const isIdent = q?.style === 'identification' || (q && q.choices.length === 0)
  const revealed = picked !== null

  useEffect(() => {
    startedAt.current = Date.now()
    setReported(false)
  }, [i])

  async function record(chosen: string, correct: boolean) {
    setResults((r) => [...r, { question: q, correct }])
    if (q.id)
      await db.attempts.add({
        questionId: q.id,
        subject: q.subject,
        topic: q.topic,
        chosen,
        correct,
        msTaken: Date.now() - startedAt.current,
        at: Date.now(),
      })
  }

  function choose(label: string) {
    if (picked) return
    setPicked(label)
    record(label, label.toUpperCase() === q.answer.toUpperCase())
  }

  function submitTyped() {
    if (!typed.trim() || picked !== null) return
    setPicked(typed)
    const auto = normalize(typed) === normalize(q.answer)
    if (auto) {
      setSelfGrade(true)
      record(typed, true)
    }
  }

  function grade(correct: boolean) {
    setSelfGrade(correct)
    record(typed, correct)
  }

  function next() {
    setPicked(null)
    setTyped('')
    setSelfGrade(null)
    setI((n) => n + 1)
  }

  async function report() {
    if (!q.id) return
    await db.questions.update(q.id, { reported: true })
    setReported(true)
  }

  if (done) {
    const score = results.filter((r) => r.correct).length
    const missedTopics = [...new Set(results.filter((r) => !r.correct).map((r) => r.question.topic).filter(Boolean))]
    const pct = Math.round((score / Math.max(results.length, 1)) * 100)
    return (
      <div className="stack">
        <h1>Done! 🎉</h1>
        <div className="card stack center">
          <span className="tile-num">{score} / {results.length}</span>
          <span className="muted">{pct >= 75 ? 'Passing! Keep it up.' : 'Below 75%. These topics need another round.'}</span>
        </div>
        {missedTopics.length > 0 && (
          <div className="card stack">
            <h2>Review these topics</h2>
            <ul>{missedTopics.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div className="row">
          {onMore && <button className="btn primary" onClick={onMore}>✨ More questions</button>}
          <button className="btn" onClick={onExit}>Back to setup</button>
        </div>
      </div>
    )
  }

  const answerChoice = q.choices.find((c) => c.label.toUpperCase() === q.answer.toUpperCase())
  const gotIt = isIdent ? selfGrade : picked?.toUpperCase() === q.answer.toUpperCase()

  return (
    <div className="stack">
      <div className="row spread">
        <span className="muted small">Question {i + 1} of {questions.length}{q.topic ? ` · ${q.topic}` : ''}</span>
        <button className="btn small-btn" onClick={onExit}>Quit</button>
      </div>
      <div className="progress"><div style={{ width: `${(i / questions.length) * 100}%` }} /></div>

      {q.scenario && (
        <div className="card scenario">
          <span className="muted small">SITUATION</span>
          <p>{q.scenario}</p>
        </div>
      )}

      <div className="card stack">
        <p className="stem">{q.stem}</p>

        {isIdent ? (
          <div className="row">
            <input
              value={typed}
              disabled={picked !== null}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitTyped()}
              placeholder="Type your answer"
              autoFocus
            />
            {picked === null && <button className="btn primary" onClick={submitTyped}>Check</button>}
          </div>
        ) : (
          <div className="stack tight">
            {q.choices.map((c) => {
              const isAnswer = c.label.toUpperCase() === q.answer.toUpperCase()
              const state = !revealed ? '' : isAnswer ? 'right' : picked === c.label ? 'wrong' : 'dim'
              return (
                <button key={c.label} className={`choice ${state}`} disabled={revealed} onClick={() => choose(c.label)}>
                  <span className="choice-label">{c.label}</span>
                  <span>{c.text}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {revealed && (
        <div className="card stack">
          {isIdent ? (
            <>
              <p><span className="muted small">Answer:</span> <strong>{q.answer}</strong></p>
              {selfGrade === null && (
                <div className="row">
                  <span className="small">Were you right?</span>
                  <button className="btn" onClick={() => grade(true)}>✅ Yes</button>
                  <button className="btn" onClick={() => grade(false)}>❌ No</button>
                </div>
              )}
            </>
          ) : (
            <p className={gotIt ? 'ok' : 'err'}>
              {gotIt ? '✅ Correct!' : `❌ The answer is ${q.answer}${answerChoice ? `: ${answerChoice.text}` : ''}`}
            </p>
          )}

          {q.explanation && <p>{q.explanation}</p>}

          {q.choices.length > 0 && (
            <details open={!gotIt}>
              <summary>Why each choice is right or wrong</summary>
              <ul className="rationales">
                {q.choices.map((c) => (
                  <li key={c.label}>
                    <strong>{c.label}.</strong> {c.rationale}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {q.sourcePassage && (
            <blockquote className="source">
              <span className="muted small">From your module:</span>
              <br />“{q.sourcePassage}”
            </blockquote>
          )}

          {q.warnings && q.warnings.length > 0 && (
            <div className="card notice small">
              <strong>⚠️ Possible issue in this module:</strong>
              <ul>{q.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}

          <div className="row spread">
            <button className="btn small-btn" disabled={reported} onClick={report}>
              {reported ? 'Reported. It won\'t show again' : '🚩 Report wrong question'}
            </button>
            {(!isIdent || selfGrade !== null) && (
              <button className="btn primary" onClick={next}>
                {i + 1 < questions.length ? 'Next →' : 'See results'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
