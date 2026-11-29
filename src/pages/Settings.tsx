import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../db'
import { DEFAULT_MODEL, testGeminiKey } from '../lib/gemini'
import type { Theme } from '../App'

export default function Settings() {
  const savedKey = useLiveQuery(() => getSetting('geminiKey', ''), [])
  const savedModel = useLiveQuery(() => getSetting('geminiModel', ''), [])
  const theme = useLiveQuery(() => getSetting<Theme>('theme', 'system'), [], 'system')
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (savedKey !== undefined) setKey(savedKey)
  }, [savedKey])

  async function saveAndTest() {
    setTesting(true)
    setStatus(null)
    const result = await testGeminiKey(key)
    if (result.ok) await setSetting('geminiKey', key.trim())
    setStatus(result)
    setTesting(false)
  }

  async function removeKey() {
    await setSetting('geminiKey', '')
    setKey('')
    setStatus(null)
  }

  return (
    <div className="stack">
      <h1>Settings</h1>

      <section className="card stack">
        <h2>Gemini API key</h2>
        <p className="muted">
          Needed for AI-generated questions and voice mode. It's free and stays on this device only.
        </p>
        <div className="row">
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste your key here"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn" onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button>
        </div>
        <div className="row">
          <button className="btn primary" onClick={saveAndTest} disabled={testing}>
            {testing ? 'Testing…' : 'Save & test'}
          </button>
          {savedKey && <button className="btn" onClick={removeKey}>Remove key</button>}
        </div>
        {status && <p className={status.ok ? 'ok' : 'err'}>{status.message}</p>}

        <details>
          <summary>How to get a free key (2 minutes)</summary>
          <ol>
            <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a> and sign in with any Google account.</li>
            <li>Click <strong>Create API key</strong>.</li>
            <li>Copy the key and paste it above, then tap <strong>Save &amp; test</strong>.</li>
          </ol>
          <p className="muted small">
            No credit card needed. The free tier has a daily limit, which is usually plenty for one person.
            Google may use free-tier inputs to improve its models, so don't paste personal info or real patient data.
          </p>
        </details>

        <details>
          <summary>Advanced: AI model</summary>
          <p className="muted small">
            Leave blank to use <code>{DEFAULT_MODEL}</code> (Google's latest fast model). Only change this if
            questions stop generating with a "model not found" error.
          </p>
          <input
            defaultValue={savedModel ?? ''}
            key={savedModel ?? 'loading'}
            placeholder={DEFAULT_MODEL}
            onBlur={(e) => setSetting('geminiModel', e.target.value.trim())}
            spellCheck={false}
          />
        </details>
      </section>

      <section className="card stack">
        <h2>Appearance</h2>
        <div className="row">
          {(['system', 'light', 'dark'] as Theme[]).map((t) => (
            <button
              key={t}
              className={`btn ${theme === t ? 'primary' : ''}`}
              onClick={() => setSetting('theme', t)}
            >
              {t === 'system' ? 'Auto' : t === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>About</h2>
        <p className="muted small">
          Your modules, answers and progress are stored only in this browser on this device.
          Clearing your browser data will erase them. Backup and restore are coming in Phase 6.
        </p>
      </section>
    </div>
  )
}
