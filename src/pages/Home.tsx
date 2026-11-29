import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting } from '../db'

export default function Home() {
  const moduleCount = useLiveQuery(() => db.modules.count(), [], 0)
  const dueCount = useLiveQuery(() => db.flashcards.where('due').belowOrEqual(Date.now()).count(), [], 0)
  const hasKey = useLiveQuery(async () => !!(await getSetting('geminiKey', '')), [], true)

  return (
    <div className="stack">
      <section>
        <h1>Hi! Ready to lock in? 💪</h1>
        <p className="muted">Upload your modules, then let the app quiz you.</p>
      </section>

      {!hasKey && (
        <div className="card notice">
          <strong>AI features are off.</strong> Add your free Gemini key in{' '}
          <Link to="/settings">Settings</Link> to generate situational questions.
        </div>
      )}

      <div className="grid">
        <Link to="/library" className="card tile">
          <span className="tile-num">{moduleCount}</span>
          <span>modules uploaded</span>
        </Link>
        <Link to="/flashcards" className="card tile">
          <span className="tile-num">{dueCount}</span>
          <span>cards due today</span>
        </Link>
      </div>

      <Link to="/review" className="btn primary big">🩺 Start reviewing</Link>
    </div>
  )
}
