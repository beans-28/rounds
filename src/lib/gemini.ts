import { getSetting, type QuestionStyle } from '../db'

const API = 'https://generativelanguage.googleapis.com/v1beta'

export const DEFAULT_MODEL = 'gemini-flash-latest'

export async function getGeminiKey(): Promise<string> {
  return getSetting<string>('geminiKey', '')
}

export async function getGeminiModel(): Promise<string> {
  return (await getSetting<string>('geminiModel', '')) || DEFAULT_MODEL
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

export class GeminiError extends Error {}

/** Calls Gemini and returns parsed JSON that matches `schema`. */
async function generateJson<T>(system: string, prompt: string, schema: object): Promise<T> {
  const key = await getGeminiKey()
  if (!key) throw new GeminiError('No Gemini key yet. Add one in Settings.')
  const model = await getGeminiModel()

  let res: Response
  try {
    res = await fetch(`${API}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: 0.7,
        },
      }),
    })
  } catch {
    throw new GeminiError('Could not reach Google. Check your internet connection.')
  }

  if (!res.ok) {
    if (res.status === 429) throw new GeminiError("You've hit Gemini's free limit for now. Wait a minute (or until tomorrow) and try again.")
    if (res.status === 404) throw new GeminiError(`The AI model "${model}" wasn't found. Check the model name in Settings.`)
    if (res.status === 400 || res.status === 403) throw new GeminiError('Google rejected the request. Re-check your key in Settings.')
    if (res.status >= 500) throw new GeminiError('Gemini is having problems right now. Try again in a bit.')
    throw new GeminiError(`Unexpected error from Gemini (${res.status}).`)
  }

  const data = await res.json()
  const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? []
  const text = parts.map((p) => p.text ?? '').join('')
  if (!text) {
    const reason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason
    throw new GeminiError(`Gemini returned no answer${reason ? ` (${reason})` : ''}. Try a different section.`)
  }
  try {
    return JSON.parse(text) as T
  } catch {
    throw new GeminiError('Gemini sent back something unreadable. Try again.')
  }
}

// ---------------------------------------------------------------------------
// Question generation
// ---------------------------------------------------------------------------

export interface GeneratedChoice { label: string; text: string; rationale: string }
export interface GeneratedQuestion {
  stem: string
  choices: GeneratedChoice[]
  answer: string
  explanation: string
  topic: string
  sourceQuote: string
}
export interface GeneratedSet {
  scenario: string
  questions: GeneratedQuestion[]
  warnings: string[]
}

const SET_SCHEMA = {
  type: 'OBJECT',
  properties: {
    scenario: { type: 'STRING', description: 'Shared patient case for situational sets; empty string otherwise.' },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          stem: { type: 'STRING' },
          choices: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                label: { type: 'STRING' },
                text: { type: 'STRING' },
                rationale: { type: 'STRING', description: 'Why this choice is correct or incorrect.' },
              },
              required: ['label', 'text', 'rationale'],
            },
          },
          answer: { type: 'STRING', description: 'Correct choice label (A/B/C/D), or the expected answer for identification.' },
          explanation: { type: 'STRING', description: 'Overall rationale / key concept.' },
          topic: { type: 'STRING', description: 'Short topic name, e.g. "Preeclampsia".' },
          sourceQuote: { type: 'STRING', description: 'Short exact quote from the module that supports the answer.' },
        },
        required: ['stem', 'choices', 'answer', 'explanation', 'topic', 'sourceQuote'],
      },
    },
    warnings: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Places where the module seems outdated or contradicts current nursing standards. Empty if none.',
    },
  },
  required: ['scenario', 'questions', 'warnings'],
}

const SYSTEM = `You are an experienced Filipino clinical instructor writing nursing exam questions in the style of Philippine nursing school exams and the PNLE.

Rules:
- Base every question ONLY on the provided module text. Each question must include a short exact quote from the module (sourceQuote) that supports the answer.
- Test application, prioritization and clinical judgment (ABC, Maslow, safety, nursing process), not just recall, unless the style is identification.
- Multiple-choice and situational questions have exactly 4 choices labeled A, B, C, D, one clearly best answer, and plausible distractors.
- Give a rationale for EVERY choice: why the correct one is best and why each other one is wrong.
- Vary which letter is correct.
- Use clear English. Use realistic Filipino patient names and settings when writing cases.
- If anything in the module looks outdated or wrong compared with current nursing standards, still write questions only from correct content, and describe the issue in "warnings".`

const STYLE_INSTRUCTIONS: Record<QuestionStyle, (n: number) => string> = {
  situational: (n) =>
    `Write ONE realistic patient situation (3-5 sentences: age, setting, presenting signs, relevant vitals/labs) in "scenario", followed by ${n} linked multiple-choice questions about that same patient (e.g. priority assessment, first nursing action, expected findings, health teaching, evaluation).`,
  'multiple-choice': (n) =>
    `Write ${n} independent multiple-choice questions. Leave "scenario" as an empty string. Short clinical vignettes inside a stem are fine.`,
  identification: (n) =>
    `Write ${n} identification questions (a definition, description or clue whose answer is a specific term, value, drug or condition). Leave "scenario" empty. "choices" must be an empty array. "answer" is the expected term; put alternate acceptable answers in "explanation".`,
  'true-false': (n) =>
    `Write ${n} true-or-false statements, mixing true and false ones. Leave "scenario" empty. Each has exactly 2 choices: A "True" and B "False", each with a rationale. "answer" is "A" or "B".`,
}

export async function generateQuestionSet(opts: {
  moduleTitle: string
  subject: string
  passages: string
  style: QuestionStyle
  count: number
}): Promise<GeneratedSet> {
  const prompt = `Subject: ${opts.subject}
Module: ${opts.moduleTitle}

${STYLE_INSTRUCTIONS[opts.style](opts.count)}

--- MODULE TEXT START ---
${opts.passages}
--- MODULE TEXT END ---`

  const set = await generateJson<GeneratedSet>(SYSTEM, prompt, SET_SCHEMA)
  if (!Array.isArray(set?.questions) || set.questions.length === 0)
    throw new GeminiError('Gemini did not produce any questions. Try a section with more content.')
  return { scenario: set.scenario ?? '', questions: set.questions, warnings: set.warnings ?? [] }
}
