import Dexie, { type EntityTable } from 'dexie'

// Everything lives in the browser's IndexedDB on the user's own device.

export const SUBJECT_PRESETS = [
  'Fundamentals',
  'Pharmacology',
  'Maternal',
  'Pediatrics',
  'Medical-Surgical',
  'Psychiatric',
  'Community Health',
  'Leadership & Management',
] as const

export const PNLE_PAPERS = [
  'NP I – Foundations of Professional Nursing Practice',
  'NP II – Community Health, Maternal & Child',
  'NP III – Physiologic & Psychosocial Alterations (A)',
  'NP IV – Physiologic & Psychosocial Alterations (B)',
  'NP V – Physiologic & Psychosocial Alterations (C)',
] as const

export type QuestionStyle = 'situational' | 'multiple-choice' | 'identification' | 'true-false'

export interface Module {
  id?: number
  title: string
  subject: string
  tags: string[]
  pnlePaper?: string
  fileName: string
  fileType: string
  text: string // full extracted text
  createdAt: number
}

export interface Chunk {
  id?: number
  moduleId: number
  index: number
  heading?: string
  text: string
}

export interface Choice {
  label: string // A, B, C, D
  text: string
  rationale: string
}

export interface Question {
  id?: number
  moduleId?: number
  subject: string
  topic?: string
  style: QuestionStyle
  scenario?: string // shared case for situational sets
  setId?: string // groups linked situational questions
  stem: string
  choices: Choice[]
  answer: string // correct label (or text for identification)
  explanation?: string
  warnings?: string[] // AI-flagged possible module errors
  sourcePassage?: string
  source: 'gemini' | 'offline-ai' | 'manual' | 'import'
  reported?: boolean
  createdAt: number
}

export interface Attempt {
  id?: number
  questionId: number
  subject: string
  topic?: string
  chosen: string
  correct: boolean
  msTaken: number
  at: number
}

export interface Flashcard {
  id?: number
  front: string
  back: string
  subject: string
  topic?: string
  moduleId?: number
  // FSRS scheduling fields are added in Phase 3
  due: number
  createdAt: number
}

export interface StudySession {
  id?: number
  kind: 'case' | 'voice' | 'flashcards' | 'focus' | 'mock'
  startedAt: number
  endedAt?: number
  subject?: string
}

export interface ExamDate {
  id?: number
  name: string
  date: string // YYYY-MM-DD
}

export interface Setting {
  key: string
  value: unknown
}

// DB name kept as 'nursing-reviewer' so saved data survives renames.
export const db = new Dexie('nursing-reviewer') as Dexie & {
  modules: EntityTable<Module, 'id'>
  chunks: EntityTable<Chunk, 'id'>
  questions: EntityTable<Question, 'id'>
  attempts: EntityTable<Attempt, 'id'>
  flashcards: EntityTable<Flashcard, 'id'>
  sessions: EntityTable<StudySession, 'id'>
  exams: EntityTable<ExamDate, 'id'>
  settings: EntityTable<Setting, 'key'>
}

db.version(1).stores({
  modules: '++id, subject, createdAt',
  chunks: '++id, moduleId, [moduleId+index]',
  questions: '++id, moduleId, subject, setId, reported, createdAt',
  attempts: '++id, questionId, subject, correct, at',
  flashcards: '++id, subject, moduleId, due',
  sessions: '++id, kind, startedAt',
  exams: '++id, date',
  settings: 'key',
})

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return (row?.value as T) ?? fallback
}

export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value })
}
