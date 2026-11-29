import { getSetting } from '../db'

const API = 'https://generativelanguage.googleapis.com/v1beta'

export async function getGeminiKey(): Promise<string> {
  return getSetting<string>('geminiKey', '')
}

/**
 * Checks a key by listing available models. This does not use up
 * any generation quota.
 */
export async function testGeminiKey(key: string): Promise<{ ok: boolean; message: string }> {
  if (!key.trim()) return { ok: false, message: 'Paste a key first.' }
  try {
    const res = await fetch(`${API}/models?pageSize=1`, {
      headers: { 'x-goog-api-key': key.trim() },
    })
    if (res.ok) return { ok: true, message: 'Key works! AI features are ready.' }
    if (res.status === 400 || res.status === 403)
      return { ok: false, message: 'Google rejected this key. Double-check that you copied all of it.' }
    if (res.status === 429)
      return { ok: false, message: 'The key is valid, but you have hit the free limit for now. Try again later.' }
    return { ok: false, message: `Unexpected response from Google (${res.status}).` }
  } catch {
    return { ok: false, message: 'Could not reach Google. Check your internet connection.' }
  }
}
