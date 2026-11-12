# Document-to-quiz workspace

The standalone Study page has been replaced by `/quizzes`. `/materials` remains
an authenticated redirect so existing links do not break. Mobile and desktop
navigation, dashboard actions, saved-document links, assistant links, and progress
empty states now point to the quiz workflow.

## Current behavior

1. Upload one PDF or TXT file, using Browse files or drag and drop. Existing server
   validation and private storage apply: maximum 10 MiB, non-empty files, actual MIME
   checks, bounded PDF extraction, and UTF-8 TXT content limited to 1,000,000 bytes.
2. The saved document is selected automatically. Choose one or more question types:
   **Multiple Choice**, **Enumeration**, **True or False**, or **Identification**.
   Set a difficulty and question count (up to 30, with at least one question per
   selected type).
3. The setup summary reflects the real selected source and format. Only the source
   ID and format are remembered for this browser session under an account-specific
   sessionStorage key. No private text, credentials, scores, or questions are stored.
4. Saved documents support title search, pagination, reuse, details, editing,
   authorized downloads, and confirmed deletion. Details offer **Use for quiz**,
   replacing the former study review action. Existing notes and earlier browser
   materials remain accessible; no existing records or files were removed.

Quiz generation uses the selected document as server-side context for Gemini. It
creates a private, persisted quiz session; answers are saved and graded on the
server, and a completed generated quiz earns the existing completion reward. The
browser receives neither answer keys nor provider credentials before completion.

Set `GEMINI_API_KEY` in `backend/.env` to a Google AI Studio key before using this
feature. Keep it server-side (never use a `VITE_` variable), then restart the Laravel
server or clear its configuration cache. `GEMINI_MODEL` defaults to
`gemini-3.8-flash`; change it only to a model available to that key/project.

The removed study-review task is no longer offered. Four applicable daily tasks
remain, with totals derived from the definitions (45 possible local demo coins).
Existing review history, coin claims, balances, accounts, and pets are preserved.

## Implementation

- `frontend/src/pages/QuizzesPage.tsx`: upload, source list, type selection, settings,
  generation loading/errors, and existing source detail integration.
- `backend/app/Http/Controllers/AiLearningController.php`: validates an owned source,
  requests structured Gemini output, validates it again, and stores the quiz/session.
- `backend/app/Http/Controllers/GeneratedQuizSessionController.php`: serves private
  sessions, saves answers, and performs server-side grading.
- `frontend/src/styles/quizzes.css`: scoped lavender/white cards, restrained borders,
  responsive desktop summary, mobile stacking, focus styling, reduced-motion support.
- `frontend/src/types/quizSetup.ts`, `services/quizSetup.ts`: explicit format types,
  descriptive format data, validated session preference storage.
- Updated routing, AppShell navigation, dashboard links, source reader actions,
  daily task counts, and assistant/progress/settings references.

Existing server-side material APIs and storage remain as described in
[STUDY_MATERIALS.md](STUDY_MATERIALS.md). The old standalone library page is no longer
routed. Its earlier browser script describes that previous interface; use the new
quiz-setup browser script for this interface.

## Verification

From `frontend/`: `npm.cmd run lint` and `npm.cmd run build`.
From `backend/`: `php -d extension=pdo_sqlite vendor/phpunit/phpunit/phpunit` on
this machine. Tests use isolated in-memory SQLite and do not reset live MySQL.

Real browser check: `node frontend/scripts/check-quiz-setup.mjs` from the repository
root, with Vite/Laravel running and an isolated Chrome profile using CDP port 9224.
It checks authentication, navigation/redirects, uploads and MIME rejection, format
selection, session restoration, private-content storage exclusion, keyboard radio
controls, document search/reuse, details, sample pet reaction, reduced motion,
network recovery, dashboard source links, daily tasks, and 320/390/768/1280px layouts.
Only that run's own QA documents are removed; its QA account and pet are retained.

Executed results: frontend lint and build passed; the Laravel regression suite
passed **55 tests / 483 assertions**. The browser script passed the workflow,
keyboard, persistence, error-recovery, pet, navigation, and responsive checks above.
A separate focused check confirmed that deleting the selected source clears the
setup and accurately reports deletion. Desktop and mobile screenshots are saved
in `.tools/quiz-setup-desktop.png` and `.tools/quiz-setup-mobile.png`.
