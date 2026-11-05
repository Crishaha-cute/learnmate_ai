# LearnMate features and storage

Accounts, pets, subjects, and study materials persist in Laravel/MySQL using Sanctum
cookie sessions. PDF/TXT files use private Laravel storage. Notes and extracted text
are read through authenticated APIs and are not stored in new browser workspace data.
See [the quiz workspace guide](../QUIZ_SETUP.md) for the current interface and
[the storage guide](../STUDY_MATERIALS.md) for endpoints and file limitations.

## Available

- Registration, login/logout, session restoration, protected routes, and pet onboarding.
- One server-owned pet per account, naming/renaming, existing six-species pose animations,
  pet interactions, room backgrounds, and persistent level/XP read from the API.
- Document-to-quiz workspace: private PDF/TXT uploads, Enumeration / True or False /
  Identification selection, live setup summary, session preferences, saved-source
  search and pagination, edits, secure downloads, and confirmed deletion. The former
  Study tab redirects to Quizzes. Generation remains visibly unavailable.
- Assistant keyword search over private notes and extracted document text; explicitly
  not AI-generated answers.
- Manual flashcards and local reviews, streaks, progress, reminders, pet care preferences,
  existing daily task/coin claims, profile editing, JSON export, local-data clearing.
- Earlier browser-only notes, links, and PDF/DOCX/TXT documents remain readable and
  downloadable from the earlier-library view. They are not silently uploaded.

## Still local or unavailable

Flashcards, review history, care preferences, and existing demo coin claims remain
local prototype data. Coins are not server-verified currency; this stage adds no XP
rewards. OAuth, emailed password recovery, Gemini, generated quizzes/flashcards,
AI answers, and OCR remain unavailable. No feature sends materials to an AI provider.

New local state uses the account-specific `learnmate-workspace-v2:` key with an empty
materials array. Previous `learnmate-workspace:` records and `learnmate-files` IndexedDB
are preserved for explicit export/read/download. Signing out or clearing local study
preferences does not remove server materials, pets, or accounts.

## Checks

From this directory: `npm.cmd run lint`, `npm.cmd run build`.
Real browser checks: `scripts/check-auth.mjs` (isolated Chrome CDP port 9223) and
`scripts/check-quiz-setup.mjs` (port 9224), with Vite/Laravel running. The earlier
`check-library.mjs` targets the retired Study screen. Current checks cover upload,
source selection, quiz types, preferences, errors, navigation, pets, and mobile layouts.
