# LearnMate AI

**Study Smarter. Grow Together.**

LearnMate AI is a responsive learning platform where students upload private lesson
documents, prepare quizzes, practice with flashcards, and grow a virtual companion.
This monorepo contains the React frontend and Laravel API together.

## Current features

- Email/password registration, login/logout, and persistent Sanctum cookie sessions.
- One persistent pet per account: cat, dog, fox, dragon, rabbit, or owl; naming,
  renaming, and existing pose animations.
- Private PDF/TXT uploads, text extraction, saved-document search, editing, and
  authorized downloads/deletion. Ownership is enforced by Laravel.
- Quiz setup with Enumeration, True or False, and Identification formats. **Document
  quiz generation is not connected yet**; the Generate button is explicitly disabled.
- Manual flashcards, local review history, progress, reminders, and demo pet care/coins.
- A keyword-search assistant over saved text; **not AI-generated explanations**.

Gemini integration, generated questions/flashcards, OCR, verified learning rewards,
OAuth, and emailed password recovery are planned, not working features. Preferences,
reviews, flashcards, and demo coins still have browser-local state. Accounts, pets,
document metadata/text, and uploaded files use the backend.

## Layout and stack

```text
learnmate-ai/
  frontend/       React + TypeScript + Vite + Tailwind CSS SPA
  backend/        Laravel + Sanctum + MySQL API, migrations, tests
  AGENTS.md       Project engineering instructions
  CONTRIBUTING.md Feature branches, reviews, and merge-conflict guidance
  docs/           GitHub preparation and publishing notes
```

The lockfiles currently include React 19, Vite 8, Laravel 13, Sanctum 4, and
`smalot/pdfparser`. Commit both `frontend/package-lock.json` and
`backend/composer.lock`; install from them rather than upgrading during setup.

## Prerequisites

- Windows 11 with Laragon, or an equivalent PHP/MySQL development environment.
- Git and access to the team's GitHub repository.
- Node.js 22.12 or newer compatible with the locked Vite version; npm.
- PHP **8.4**, matching the tested Windows setup, and Composer 2.
- MySQL 8 and HeidiSQL or another database client.
- PHP extensions required by Laravel and the lockfile, including `pdo_mysql`,
  `mbstring`, `fileinfo`, and `zlib`. Enable ZIP or provide an unzip tool for Composer
  archives. `pdo_sqlite` is required for isolated automated tests.

In Laragon, select PHP 8.4, start MySQL, and use **Laragon Terminal** so its tools
are on PATH. Check:

```powershell
git --version
node --version
npm.cmd --version
php -v
php --ini
composer -V
```

Use `npm.cmd` in PowerShell if execution policy blocks `npm.ps1`; no system-wide
policy change is needed. Enable missing extensions in the PHP installation shown
by `php --ini`, then reopen the terminal.

## Clone the monorepo

Accept the owner's repository invitation first. Then run:

```powershell
cd C:\laragon\www
git clone https://github.com/Crishaha-cute/learnmate_ai.git learnmate-ai
cd learnmate-ai
```

Clone once at the root. Do not initialize separate repositories in `frontend/` or
`backend/`. Before the owner's first upload, see the
[publishing handoff](docs/GITHUB_PREPARATION.md); teammates can clone the application
after that first push.

## Local MySQL database

**Every teammate needs their own local database and `.env` files. Do not share a
production database, another teammate's environment, app key, or database export.**

1. Start MySQL in Laragon.
2. Open HeidiSQL and connect to your local MySQL instance with your own credentials.
   Verify its hostname and port.
3. Create a new database named `learnmate_ai`, using `utf8mb4` and
   `utf8mb4_unicode_ci`, or choose a personal database name.
4. Use a local account authorized to create and update tables in that database.

Equivalent SQL for a **new** empty database, run in your own MySQL instance:

```sql
CREATE DATABASE learnmate_ai
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

If the database already exists, inspect and reuse the intended development database;
do not drop it. Migrations create tables without needing a shared dump.

## Laravel backend setup

From the repository root:

```powershell
cd backend
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
composer install
```

Edit **local** `backend/.env`: replace the MySQL credential placeholders with your
own values and select your own database. Do not commit it. On a newly created
environment with an empty `APP_KEY`, run once:

```powershell
php artisan key:generate
php artisan config:clear
php artisan migrate
composer check-platform-reqs
```

Do not regenerate an existing app key or run database-reset commands to solve
setup problems. No seeding is required: register your own account in the frontend.
The scaffold seeder is not needed.

The backend's extra Vite/npm scaffold is not used for this React SPA. No second
npm installation in `backend/` is needed; use the separate servers below instead
of the generic Composer `setup`/`dev` scaffold shortcuts.

## Frontend setup

From the repository root:

```powershell
cd frontend
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
npm.cmd ci
```

`npm ci` uses the committed lockfile. Do not use `--force` or
`--legacy-peer-deps` to hide dependency conflicts.

## Environment configuration

| Variables | Each teammate configures |
| --- | --- |
| `backend/.env`: `APP_KEY` | Generate a different local key once; never copy someone else's |
| `APP_URL` | `http://localhost:8000` for this local setup |
| `DB_CONNECTION`, `DB_HOST`, `DB_PORT` | MySQL and your local server address/port |
| `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Your development database and credentials |
| `FRONTEND_URL` | Exact frontend origin, normally `http://localhost:5173` |
| `FRONTEND_ADDITIONAL_ORIGINS` | Extra exact origins only when needed; no wildcard |
| `SANCTUM_STATEFUL_DOMAINS` | Matching frontend hosts and ports, without URL schemes |
| `SESSION_*` | Keep the example's local HTTP settings; use secure HTTPS cookies in deployment |
| `frontend/.env`: `VITE_API_URL` | Keep `/backend` for Vite's local proxy |

Examples contain no real keys or passwords. Keep queues synchronous
(`QUEUE_CONNECTION=sync`, `QUEUE_FAILED_DRIVER=null`) and keep the database
session/cache configuration; migrations create its supporting tables.

Never put Gemini keys or credentials in `VITE_*` variables: these are public in
browser bundles. Gemini is not connected. Its example key entry is commented out
and belongs only on the backend when that integration is implemented.

## Run the application

Use two terminals. In the first:

```powershell
cd C:\laragon\www\learnmate-ai\backend
php artisan serve --host=0.0.0.0 --port=8000
```

In the second:

```powershell
cd C:\laragon\www\learnmate-ai\frontend
npm.cmd run dev:network
```

Open **http://<your-computer-LAN-IP>:5173** on a phone connected to the same
Wi-Fi network. Vite proxies `/backend` requests to Laravel on port 8000.
`localhost` on the phone refers to the phone, not the development computer.
For desktop-only development, keep `localhost` consistent and avoid switching
it with `127.0.0.1` or Laragon `.test` domains during a session. If intentionally
changing origins, update CORS/Sanctum together and run `php artisan config:clear`.
Restart Vite after changing frontend environment values.

For public access, set `LOCAL_NETWORK_ACCESS=true` in `backend/.env`, clear the
Laravel config, start the backend and frontend as above, then run
`npm.cmd run tunnel` from `frontend/`. The command rewrites the public Host
header for Vite. Open the HTTPS URL printed by ngrok.
Tunnel only port 5173; Vite proxies API requests to the local Laravel server.

### Install as a PWA

The production frontend includes a web app manifest, branded icons, and a
service worker. Build and preview it with:

```powershell
cd C:\laragon\www\learnmate-ai\frontend
npm.cmd run build
npm.cmd run preview -- --host=0.0.0.0 --port=4173
```

For a public HTTPS URL, run this in another terminal:

```powershell
cd C:\laragon\www\learnmate-ai\frontend
npm.cmd run pwa:tunnel
```

Open the resulting HTTPS URL over HTTPS, such as the ngrok URL, in a supported mobile
browser and choose **Install app** or **Add to Home screen**. Service workers
require HTTPS outside localhost. API requests are kept network-first and are
not cached by the service worker.

PDF extraction needs PHP CLI available to the web process. Uploads live in
`backend/storage/app/private/materials`, outside the web root. Do not expose this
directory with a symlink, web-server alias, or public URL. Allow the server to write
to `storage/` and `bootstrap/cache/`.

## Migrations and checks

After pulling schema changes, review the migration and apply it to your own database:

```powershell
cd backend
php artisan migrate:status
php artisan migrate
php vendor/phpunit/phpunit/phpunit
php vendor/bin/pint --test
```

Tests use **in-memory SQLite**, not the MySQL development database. Feature tests
refuse persistent databases. If the `pdo_sqlite` DLL is installed but not globally
enabled on Windows, invoke PHPUnit directly:

```powershell
php -d extension=pdo_sqlite vendor/phpunit/phpunit/phpunit
```

Do not pass that extension flag only to `artisan test`: its child process may not
inherit it. If the test database safety guard fires, check `phpunit.xml` and
process-level `DB_*` variables; do not point tests at real data.

Frontend checks, from `frontend/`:

```powershell
npm.cmd run lint
npm.cmd run build
```

Optional browser scripts need running servers and an isolated Chrome profile.
They create QA accounts and must not run against production. See
[QUIZ_SETUP.md](QUIZ_SETUP.md) for the current UI checks.

## Team workflow

Keep `main` stable. Use `feature/*` branches and pull requests:

```powershell
git switch main
git pull --ff-only origin main
git switch -c feature/quizzes
# Make and test a focused change.
git add frontend/src/pages/QuizzesPage.tsx
git diff --cached
git commit -m "feat: improve quiz setup"
git push -u origin feature/quizzes
```

Open a PR from your branch into `main` and request a teammate review. Do not commit
routine feature changes directly to `main`, overwrite another person's work, or
force-push. [CONTRIBUTING.md](CONTRIBUTING.md) covers reviews and conflict resolution.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Cannot clone/push | Accept the invitation and authenticate with Git Credential Manager or SSH; never embed tokens in URLs |
| Git reports dubious ownership in the prepared workspace | Use the exact command-scoped `safe.directory` commands in the publishing handoff; teammate clones have their own metadata ownership |
| Could not reach LearnMate | Laravel must run on 8000 and Vite must proxy `/backend`; use `localhost:5173` |
| Login redirects back / 401 after login | Match frontend origins in CORS and hosts/ports in Sanctum; clear backend config and old site cookies |
| CSRF 419 | Use the existing authenticated client, cookie session, and consistent browser origin; retry sign-in |
| Unknown database / access denied | Verify your own MySQL instance, database, local account, password, and port |
| Missing users/sessions/cache/pets tables | Review and run `php artisan migrate`; do not reset the database |
| Missing PHP extension | Use Laragon Terminal; inspect `php --ini` and `composer check-platform-reqs` |
| Composer cannot extract archives | Enable ZIP or provide an unzip tool, then rerun `composer install` |
| `npm.ps1` is blocked | Use `npm.cmd` in PowerShell |
| Port already in use | Check for an existing dev server; coordinate intentional port/origin changes |
| PDF has no text | Scanned documents need OCR, which is unavailable; use a text PDF or UTF-8 TXT |
| Upload rejected | PDF/TXT only, up to 10 MiB; TXT text up to 1,000,000 bytes; contents must match type |
| Lockfile merge conflict | Settle manifest changes, regenerate with the package manager, then install/test; keep the lockfile |

## Further documentation

- [CONTRIBUTING.md](CONTRIBUTING.md): collaboration rules.
- [GitHub preparation](docs/GITHUB_PREPARATION.md): exclusions, privacy status,
  initial commit/push commands, and teammate invitations.
- [AUTHENTICATION.md](AUTHENTICATION.md), [PET_MANAGEMENT.md](PET_MANAGEMENT.md): API behavior.
- [STUDY_MATERIALS.md](STUDY_MATERIALS.md): private storage and extraction limits.
- [QUIZ_SETUP.md](QUIZ_SETUP.md), [frontend/LOCAL_FEATURES.md](frontend/LOCAL_FEATURES.md): current UI and local state.
- [AGENTS.md](AGENTS.md): engineering instructions; read before changes.
