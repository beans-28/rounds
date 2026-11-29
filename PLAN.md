# Rounds

A free, offline-capable review app for nursing students. Upload your modules, get situational questions and an AI "clinical instructor" to quiz you, and let the app track what you keep forgetting.

Nursing-focused, but covers **all nursing exams** (quizzes, prelims/midterms/finals, and PNLE), not just the boards.

---

## Core decisions

| Topic | Decision |
|---|---|
| Format | Web app that works offline (PWA): runs on phones and laptops |
| Distribution | Free GitHub Pages link, plus a downloadable copy. No `.exe`, no paid hosting |
| Data storage | Everything stays on the user's device (IndexedDB). No server, no accounts |
| AI approach | **Hybrid:** built-in ML for smart features, Gemini (free tier) for question generation and voice, optional in-browser model for offline AI |
| Gemini key | Each user pastes their own free key from Google AI Studio. The app works without a key, minus AI generation |
| Tech stack | Vite + React + TypeScript, `vite-plugin-pwa`, Dexie (IndexedDB) |

### AI layers

| Layer | Runs where | Needs internet? | Used for |
|---|---|---|---|
| **Built-in ML** | On device | No | Spaced repetition (FSRS), meaning-based search, auto-tagging, weak-spot prediction |
| **Gemini (free tier)** | Google's servers | Yes | Situational questions, rationales, voice conversation (main AI) |
| **Offline AI mode** (optional) | On device (WebLLM) | Only for the first download | Backup question generation on laptops without internet. Weaker quality, clearly labeled |

---

## Phase 0: Setup
- [x] Set up the Vite + React + TypeScript project
- [x] Add PWA support (installable, works offline after first load)
- [x] Set up the local database (Dexie): modules, questions, attempts, flashcards, sessions, settings
- [x] Basic layout and navigation (Home, Library, Review, Flashcards, Dashboard, Settings)
- [x] Settings page: paste and test a Gemini API key, with a link to step-by-step instructions
- [x] Mobile-first styling, plus dark mode

## Phase 1: Module library and situational case mode
**Module library**
- [ ] Upload PDF (`pdf.js`), Word `.docx` (`mammoth`), PowerPoint `.pptx` (`JSZip`), and `.txt`
- [ ] Extract and store the text, split into sections or chunks
- [ ] Detect scanned PDFs and offer OCR (`tesseract.js`), slow but works offline
- [ ] Organize by subject with nursing presets: Fundamentals, Pharma, Maternal, Pedia, Med-Surg, Psych, CHN, Leadership/Management, plus custom subjects (e.g., "NCM 112 Finals")
- [ ] Optional PNLE tag (Nursing Practice I–V)
- [ ] Built-in module reader

**Situational case mode (Gemini)**
- [ ] Pick a module or section, then generate a patient scenario with 3–5 linked questions
- [ ] Question styles: situational (default), multiple choice, identification, true/false
- [ ] Rationale for every choice (why the right one is right, why the others are wrong)
- [ ] Show the source passage from her module for each question
- [ ] Save generated questions to a local question bank for reuse without the AI
- [ ] "Report wrong question" button (flags it and hides it from the rotation)
- [ ] Prompt rules: stay grounded in the module, follow nursing exam style, flag anything that disagrees with current standards

## Phase 2: Voice conversation mode
- [ ] Speech-to-text via Web Speech API (Chrome/Edge, needs internet)
- [ ] Text-to-speech for replies (works offline)
- [ ] Personas: **Clinical Instructor** (default, oral quiz with follow-ups), Tutor (explains gently), Strict Examiner
- [ ] Conversation stays tied to the selected module
- [ ] Scenario twists ("What if the RR drops to 10?")
- [ ] Typed fallback when voice isn't supported
- [ ] End-of-session summary: what she got right, what to review

## Phase 3: Memory and tracking (built-in ML)
- [ ] Log every attempt (question, answer, correct/incorrect, time, topic)
- [ ] Spaced repetition using **FSRS** (`ts-fsrs`): missed items come back on an adaptive schedule
- [ ] "Due today" review queue on the home screen
- [ ] Save any AI explanation as a flashcard in one tap
- [ ] Fill-in-the-blank cards from her own modules (hide key terms and values)
- [ ] **Meaning-based search** with an in-browser embedding model (`transformers.js`): "low potassium" finds "hypokalemia"
- [ ] **Auto-tagging** of modules and questions by topic
- [ ] **Weak-topic dashboard:** accuracy by subject and topic, trends over time
- [ ] **Weak-spot prediction:** topics likely to be forgotten soon, put first in the next session

## Phase 4: Lock-in features
- [ ] Focus timer (Pomodoro 25/5 and 50/10) with fullscreen mode
- [ ] "Don't leave the tab" warning during focus sessions
- [ ] Daily goal and streaks, with an activity heatmap
- [ ] Countdowns to several exam dates (e.g., midterms and PNLE)
- [ ] PNLE mock board exam: 100 items per paper, timed, with the real passing rule (75% average, no paper below 60%)

## Phase 5: Offline AI mode (optional)
- [ ] In-browser small LLM via **WebLLM** (one-time download, about 1–4 GB)
- [ ] Device check: only offered on capable laptops, hidden on weak devices
- [ ] Used as a fallback when there's no internet or no Gemini key
- [ ] Clear "lower quality, double-check answers" label on everything it generates

## Phase 6: Sharing and polish
- [ ] Export and import question packs and flashcards (a file to share in the GC)
- [ ] Back up and restore all progress (move to a new phone)
- [ ] Shareable score card image
- [ ] Deploy to GitHub Pages, plus a downloadable offline copy
- [ ] Simple "how to get your free Gemini key" guide for friends

---

## Safeguards (apply throughout)
- Every AI question shows the module passage it came from
- "Report wrong question" on every question
- Reminder that Course Hero and Studocu modules can be outdated or wrong, so check against textbooks or instructors
- Warn users not to put personal info or real patient data into the AI (Gemini's free tier may use inputs for training)
- Offline AI output is always labeled as lower quality

## Open questions
- [ ] App name
- [ ] Ask the girlfriend: what frustrates her most about her current routine? (adjust Phase 1–2 priorities)
- [ ] Test Gemini's free-tier daily limits against real study sessions
