# Stage 3: persistent study library

**Current frontend:** the standalone Study screen has since been replaced by the
[document-to-quiz workspace](QUIZ_SETUP.md). The APIs, private storage, and data
described here remain in place. UI descriptions and browser-library checks below
record the earlier Stage 3 implementation.

Subjects, notes, file metadata, and extracted text now persist in MySQL. Uploaded
PDF/TXT bytes live on Laravel's private `materials` disk. The existing Sanctum
cookie session identifies the owner on every request. No document is sent to an
AI provider, and this stage adds no quizzes, flashcard generation, or XP rewards.

## Database and files

Applied additive migration:
`backend/database/migrations/2026_11_05_040000_create_study_library_tables.php`.
It creates `subjects` and `study_materials`; existing tables and rows remain.

- Subject: user foreign key, name (100 characters), normalized name key, timestamps,
  unique `(user_id, name_key)`. Names are trimmed and compared case-insensitively.
- Material: user foreign key, nullable subject foreign key, title (200 characters),
  validated type (`pdf`, `txt`, `note`), original filename, private path, MIME, byte
  size, text content, extraction status/error, timestamps, owner/date/type indexes.
- User deletion cascades metadata; subject deletion sets material subjects to null.
- `User::subjects()` / `studyMaterials()`, `Subject::user()` / `studyMaterials()`,
  and `StudyMaterial::user()` / `subject()` provide Eloquent relationships.

The dedicated local disk is configured in `backend/config/filesystems.php`:
`backend/storage/app/private/materials/{user_id}/{uuid}.{pdf|txt}`. It has no public
URL, serving route, or public symlink. Do not change its root to `public/` or expose
`storage/app/private` in a web server. Back up the database and private files together.

The file path and owner ID are absent from API data. Downloads authorize ownership
and return attachments with fixed MIME types, `nosniff`, sandbox CSP, and private
no-store headers. Notes and extracted text render as text, never as HTML.

## API

Every endpoint requires `auth:sanctum`. Mutations use the existing CSRF/session
protection; CORS now allows DELETE for the configured frontend origins.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/subjects` | Owner's subjects in `{data: [...]}` |
| POST | `/api/subjects` | Create `{name}`, 201 |
| PATCH | `/api/subjects/{subject}` | Rename `{name}` |
| DELETE | `/api/subjects/{subject}` | Preserve materials; return 204 |
| GET | `/api/study-materials` | Owner's paginated metadata |
| POST | `/api/study-materials` | Upload or create note, 201 |
| GET | `/api/study-materials/{material}` | Metadata plus content |
| PATCH | `/api/study-materials/{material}` | Title, subject, manual-note content |
| DELETE | `/api/study-materials/{material}` | Delete owned row and file, 204 |
| GET | `/api/study-materials/{material}/file` | Authorized original attachment |

Lists return `{data: [...], meta: {current_page, last_page, per_page, total}}`.
Query options: `search` (title), `subject_id`, `type`, `sort` (`newest`, `oldest`,
`title`, `title_desc`), `page`, and `per_page` (1–100, default 12). The assistant
uses optional `text` keyword search across title/content; those results include a
bounded excerpt. Content is omitted from ordinary metadata lists.

Manual-note JSON: `{title, type: "note", content, subject_id: null | number}`.
Upload multipart fields: `title`, `type: "pdf" | "txt"`, optional `subject_id`,
and `file`. The browser supplies the multipart boundary. Do not send `user_id`,
paths, original-file metadata, or extraction metadata. Updates cannot replace
file bytes, type, owner, or extracted content.

Validation returns 422 with field errors. Missing and foreign-owned IDs return
404; guests return 401. Failed persistence returns a safe retryable 503. Private
library exception responses suppress debug traces, SQL, and filesystem paths,
including with development debug enabled.

## Validation and text extraction

- Files must be non-empty and at most 10 MiB. Actual file contents are checked with
  PHP Fileinfo, not browser MIME or extension alone. PDF/TXT extensions must agree
  with the requested type. DOCX and new saved-link materials are outside this API.
- Notes must contain 1–100,000 characters after trimming.
- TXT must be non-empty valid UTF-8, optionally with a UTF-8 BOM, without binary
  control bytes; text is limited to 1,000,000 bytes. Invalid encodings are rejected
  rather than silently corrupted. Windows-1252/UTF-16 files should be saved as UTF-8.
- PDF text extraction uses Composer dependency `smalot/pdfparser` (locked 2.13.1),
  through reusable `MaterialTextExtractor`. The parser runs in a separate PHP CLI
  process with a 15-second timeout, 128 MiB memory cap, 16 MiB stream decode cap,
  and suppressed parser logs/errors. Original filenames never become shell code.
- PDF headers, completion markers, parseability, and pages are checked. Malformed,
  encrypted, timed-out, or excessively complex PDFs return a safe 422. Successful
  extraction records `complete`. A valid PDF with no text records `no_text` and an
  honest OCR-unavailable message. Text longer than 1,000,000 bytes is truncated at
  a UTF-8 boundary and records `limited` plus a clear explanation.
- OCR and password-protected PDF support are not implemented. PDF formatting and
  reading order depend on the source document. The original remains downloadable.

Parser usage reference: [upstream documentation](https://github.com/smalot/pdfparser/blob/master/README.md).

Upload writes are compensated if the database insert fails. Deletion locks the
owned row, moves its file to a private `_trash/{uuid}`, commits row deletion, then
unlinks the staged file. A failed transaction restores the file. Disk failures
before deletion preserve the row and original file. Cleanup failures log a generic
administrator message without document text or exception details.

Filesystem and database commits cannot be atomic. A process/server crash can leave
staged trash or an unreferenced upload; these need administrative reconciliation
against database references and backups. Do not automatically purge `_trash`
while diagnosing a failed rollback. There is no account-deletion endpoint; any
future implementation must explicitly clean private files before cascading metadata.
Content scanning/antivirus and storage quotas are future deployment work.

## Frontend and preserved work

The app already used authenticated native fetch, not Axios. `services/api.ts`
retains that client, session-expiration behavior, CSRF retry, and Vite proxy, adding
FormData and Blob support. Uploads use a 60-second request timeout and an honest
indeterminate uploading/reading message: native fetch does not expose upload
percentage progress. JSON requests use the existing error handling.

- `MaterialsPage`: paginated real library, upload/create-note actions, title search,
  subject/type filters, sort controls, loading/error/retry/empty states.
- `StudyLibrary` components: reusable editor, note/TXT/extracted-PDF reader, secure
  downloads, rename/subject/note editing, confirmed deletion, subject CRUD.
- `LegacyLibrary`: read-only access to earlier browser-only notes/links and IndexedDB
  file downloads. Earlier content is neither automatically uploaded nor deleted.
- `services/library.ts`, `types/library.ts`: typed, centralized API contracts.
- `WorkspaceProvider`: server metadata for dashboard and existing task checks;
  document text is fetched on demand and is not written to localStorage.
- Dashboard retains its existing layout, pet card size/background, and animation
  assets. Library loading failures have retry feedback. Assistant keyword search
  now queries private server data and remains explicitly non-AI.
- Settings exports real notes/extracted text plus previous browser materials to an
  explicit JSON download. Local clearing preserves account, pet, and server library.

Existing browser-only work is retained under its original `learnmate-workspace:`
key and `learnmate-files` IndexedDB. New local preferences/reviews/flashcards use
`learnmate-workspace-v2:` with an empty materials array; no new private document
content is stored there. Existing reviews and preferences are read from the old
key until the first new local update. Export before clearing browser storage.
Reviews, manually created flashcards, pet care preferences, and existing demo coin
claims still belong to the local prototype; this stage does not make them server
verified or award new XP. Real materials persist across reloads and devices using
the same account and backend.

## Changed files

Backend additions: migration above; `app/Models/{Subject,StudyMaterial}.php`;
`app/Http/Controllers/{SubjectController,StudyMaterialController}.php`;
`app/Services/MaterialTextExtractor.php`; `scripts/extract-pdf.php`;
`tests/Feature/StudyLibraryTest.php`.

Backend modifications: `app/Models/User.php`, `routes/api.php`,
`config/filesystems.php`, `config/cors.php`, `bootstrap/app.php`,
`composer.json`, `composer.lock`.

Frontend additions: `types/library.ts`, `services/library.ts`,
`components/StudyLibrary.tsx`, `components/LegacyLibrary.tsx`,
`scripts/check-library.mjs`.

Frontend modifications: `pages/{MaterialsPage,DashboardPage,StudyAssistantPage,FeaturePages}.tsx`,
`hooks/{WorkspaceProvider.tsx,WorkspaceContext.ts}`, `services/{api,workspace}.ts`,
`index.css`, `LOCAL_FEATURES.md`. No frontend dependency was added.

## Run and verify

Existing local database credentials and app key were preserved. Run from the
repository root in separate terminals:

```powershell
cd backend
composer install
php artisan migrate
php artisan serve --host=127.0.0.1 --port=8000
```

```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --host=0.0.0.0
```

Use `http://localhost:5173`. Vite proxies `/backend` to Laravel. For another frontend
hostname, keep the existing CORS and Sanctum stateful host configuration aligned.
PHP CLI must be available to the web process and have Fileinfo, mbstring, zlib,
and the normal Laravel extensions enabled. The private storage directory must be
writable. Production HTTP/PHP upload limits must allow the 10 MiB application limit
plus multipart overhead (for example, `upload_max_filesize=10M`, `post_max_size=12M`).
Keep `APP_DEBUG=false` in production and serve only Laravel's `public/` directory.

```powershell
cd backend
php -d extension=pdo_sqlite vendor/phpunit/phpunit/phpunit
php vendor/bin/pint --test
```

```powershell
cd frontend
npm.cmd run lint
npm.cmd run build
```

The SQLite command enables the extension for this machine's test process only.
All feature tests enforce in-memory SQLite and run non-destructive migrations;
they never reset the live MySQL database. Browser scripts use real HTTP/MySQL and
an isolated headless Chrome profile with remote debugging on port 9223:
`node frontend/scripts/check-auth.mjs` and `node frontend/scripts/check-library.mjs`
from the repository root. They create clearly named QA accounts, not seeded app data.

Final executed checks (November 5, 2026):

- Laravel suite: **55 tests passed, 483 assertions**, including existing authentication
  and pet management tests and 25 study-library tests.
- `php vendor/bin/pint --test`: passed.
- `npm.cmd run lint`: passed.
- `npm.cmd run build`: passed.
- `php artisan migrate:status`: the additive study-library migration is applied.
- Real Chrome/MySQL authentication and pet browser script: passed.
- Real Chrome/MySQL library browser script: passed, including actual multipart
  PDF/TXT uploads, UTF-8, PDF extraction, authorized Blob downloads, spoof rejection,
  note edits, refresh persistence, filters/sort/pagination, assistant/dashboard
  integration, earlier-library access, JSON export, local clearing, network retry,
  subject preservation, deletion, and expired-session/guest protection. Responsive
  checks passed at 320, 390, 768, and 1280 pixels with no horizontal overflow;
  the mobile editor also fits its dialog. No runtime exceptions were reported.

Browser QA accounts/pets are retained and clearly named `qa-auth-*` / `qa-library-*`;
the library QA material fixtures and uploaded server files were removed after checks.
Existing user records and files were not deleted. The local MySQL migration was
applied without resetting the database. A mobile verification screenshot is at
`.tools/stage3-mobile.png`.

Automated library coverage includes ownership/guest access, valid PDF/TXT uploads,
UTF-8, MIME spoofing, malformed/oversized content, note validation, pagination/search/
filters, sorting, edits, protected fields, subject nulling, private downloads, no-text
PDF status, file/DB failure compensation, missing files, and deletion. Existing auth
and pet tests remain part of the suite.
