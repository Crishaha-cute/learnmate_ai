# LearnMate AI authentication

Implemented email/password authentication with Laravel 13.40, Sanctum 4.3,
MySQL, and first-party SPA session cookies. Existing page layouts, animations,
pet assets and routes are retained. The frontend uses native fetch; no Axios
or browser-stored bearer token is required.

## Local setup and start commands

Use **localhost consistently**, rather than mixing it with 127.0.0.1:

- React: http://localhost:5173
- Browser API requests: http://localhost:5173/backend (Vite development proxy)
- Laravel: http://localhost:8000 (reached by the proxy on the development machine)
- MySQL: Laragon MySQL 8, localhost:3306, database `learnmate_ai`.

PHP 8.4.27 and Composer 2.10.3 were verified on this machine. Laravel requires
PHP 8.3 or newer. PHP needs the usual Laravel extensions plus `pdo_mysql`.
Composer also needs ZIP or an unzip utility. On this machine ZIP was enabled
only for the installation command, without editing the global php.ini:

```powershell
# From backend/, if dependencies are not installed:
php -d extension=zip C:/composer/composer.phar install
# Or use composer install when PHP ZIP is already enabled.

# Create .env only if it does not already exist. Preserve an existing APP_KEY.
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Generate a key ONLY for a new installation with an empty APP_KEY:
php artisan key:generate
# Ensure learnmate_ai exists and DB credentials in .env are correct first.
php artisan migrate
# Bind Laravel to the network so the Vite proxy can serve phone requests.
php artisan serve --host=0.0.0.0 --port=8000
```

In a separate terminal:

```powershell
cd C:/laragon/www/learnmate-ai/frontend
npm.cmd run dev:network
```

Open `http://<your-computer-LAN-IP>:5173` on a phone connected to the same
Wi-Fi network. Find the address with `ipconfig` (for example,
`http://10.0.15.218:5173`). Windows Firewall must allow inbound TCP traffic
for Node/Vite on port 5173. The phone should not use `localhost`, because that
points to the phone itself.

### ngrok access

For access outside the local network, install and authenticate ngrok, then use
three terminals:

```powershell
# Terminal 1 - backend
cd C:\laragon\www\learnmate-ai\backend
php artisan config:clear
php artisan serve --host=0.0.0.0 --port=8000

# Terminal 2 - frontend
cd C:\laragon\www\learnmate-ai\frontend
npm.cmd run dev:network

# Terminal 3 - public HTTPS tunnel
cd C:\laragon\www\learnmate-ai\frontend
npm.cmd run tunnel
```

Set `LOCAL_NETWORK_ACCESS=true` in `backend/.env` before clearing the config.
Then open the `https://*.ngrok-free.app` URL printed by ngrok. Vite serves the
frontend and proxies `/backend` to Laravel, so only port 5173 needs to be
tunneled. The tunnel command rewrites the public Host header for Vite. Do not
tunnel port 8000 separately. Restart Vite after changing
frontend settings and run `php artisan config:clear` after changing backend
settings. Keep this local-only setting disabled in production.

MySQL must be running in Laragon. This implementation created `learnmate_ai`
when absent and ran only additive application migrations. No existing database
or user data was reset. The generated backend `.env` contains a newly generated
APP_KEY and is ignored by Git. No existing environment file or secret was replaced.

## Environment configuration

Backend `.env` / `.env.example`:

| Variable | Local value or requirement |
| --- | --- |
| APP_URL | http://localhost:8000 |
| FRONTEND_URL | http://localhost:5173 (primary exact CORS origin) |
| FRONTEND_ADDITIONAL_ORIGINS | Optional comma-separated additional exact origins; local example includes http://127.0.0.1:5173 |
| APP_KEY | Generated locally; never commit or replace a working key |
| DB_CONNECTION | mysql |
| DB_HOST / DB_PORT | localhost / 3306 |
| DB_DATABASE | learnmate_ai |
| DB_USERNAME / DB_PASSWORD | Your Laragon credentials; example uses root and an empty local password |
| SESSION_DRIVER | database |
| QUEUE_CONNECTION | sync (database queue tables are not used) |
| QUEUE_FAILED_DRIVER | null (failed-job database storage is not used) |
| SESSION_COOKIE | learnmate_ai_session |
| SESSION_DOMAIN | null (host-only on localhost) |
| SESSION_HTTP_ONLY | true |
| SESSION_SAME_SITE | lax |
| SESSION_SECURE_COOKIE | false for local HTTP; true for production HTTPS |
| SANCTUM_STATEFUL_DOMAINS | localhost:5173,127.0.0.1:5173; include every supported frontend host and port, without protocol |

Frontend `.env.example`: `VITE_API_URL=/backend`. This is the development
default, so a local .env is optional. Vite forwards `/backend/*` to Laravel at
`http://127.0.0.1:8000`, removing the prefix. The browser only needs access to
the frontend port, avoiding cross-origin and port-forwarding connection failures.
Do not keep an old `VITE_API_URL=http://localhost:8000` override for this setup.
VITE variables are public and must never contain secrets. Restart dev servers
after environment changes. Production builds default to same-origin API paths;
configure a deployed API URL or the hosting reverse proxy explicitly. Vite's
development proxy is not included in the production build.

For production use HTTPS on frontend/backend origins under the same site,
APP_ENV=production, APP_DEBUG=false, SESSION_SECURE_COOKIE=true, the correct
shared session domain when using subdomains, an exact FRONTEND_URL and matching
SANCTUM_STATEFUL_DOMAINS. Use a dedicated database user and protected credentials.
Secure session cookies cannot be used for ordinary HTTP local development.

If the frontend is accessed through a LAN address, set
`LOCAL_NETWORK_ACCESS=true` for local development, then run
`php artisan config:clear`. This enables local-only origin and Sanctum matching
for the phone's LAN origin. Do not enable it in production. A missing stateful
frontend entry can allow POST /login to succeed while the next GET /api/pet or
GET /api/user returns 401, redirecting the browser back to login. The local .env
includes the network address used by the current dev server; update it if that
address changes. Cookies remain scoped to the browser's chosen frontend host.

## Endpoints and security

| Method and endpoint | Behavior |
| --- | --- |
| GET /sanctum/csrf-cookie | Initializes XSRF-TOKEN and session cookies |
| POST /register | name, email, password, password_confirmation; creates MySQL user and logs in; 201 |
| POST /login | email, password, optional remember boolean; rotates session; 200 |
| POST /logout | Authenticated session logout, invalidation and CSRF rotation; 204 |
| GET /api/user | auth:sanctum; current user's id, name, email only |
| PATCH /api/user | auth:sanctum; validates and saves name to preserve the existing profile editor |

Login/register/logout use Laravel's session-enabled web middleware. API routes
use Sanctum stateful middleware. CORS allows credentials for the configured
frontend only. The client sends CSRF tokens; Laravel 13 also accepts verified
same-origin browser metadata. Requests with neither proof are rejected. The API
client retries once after obtaining a fresh CSRF cookie on 419. 401 clears the client authentication state. Validation,
network, throttling and server errors are shown without fake success. Failed
logout does not claim that the session ended.

Emails are normalized to lowercase. Registration checks uniqueness and confirmation;
passwords require 8 characters, uppercase, lowercase and a number. Inputs exceeding
bcrypt's 72-byte limit are rejected rather than silently truncated. Passwords use
Laravel Hash; neither hashes nor remember tokens are returned to the client.
Login is limited to 5 attempts/minute per normalized email and IP, plus 30/minute
per IP. Registration is limited to 5/minute per IP. Login credential errors are
generic. Profile requests cannot update email, password or privileged fields.

## Data and route behavior

Authentication state is restored from GET /api/user on startup. Protected pages
wait for that check and send guests to /login; login/register send authenticated
users to their dashboard or pet setup. The normal welcome/onboarding routes remain.

The existing DemoProvider is a compatibility presentation adapter. Its flag
demoAuthenticated is derived from AuthContext, never restored as authentication.
Stage 2 loads the current user's pet from GET /api/pet before rendering private
screens. Species, name, level and XP come from MySQL. Creation and renaming use
the authenticated pet API; see [PET_MANAGEMENT.md](PET_MANAGEMENT.md).

Old `learnmate-pet-profile:{serverUserId}` preferences can prefill onboarding drafts,
but are never proof of ownership and never import client-supplied level or XP.
Only unfinished species/name drafts may be saved to sessionStorage. Study workspaces,
care preferences, documents and demo coin rewards remain browser-local.
Clearing local study data preserves the account and saved pet. Google OAuth,
password reset/email verification, AI features, species changes and XP-award
endpoints remain unimplemented.

## Migrations

The Laravel scaffold's three migrations were applied:

- `0001_01_01_000000_create_users_table.php`: users, password_reset_tokens, sessions.
- `0001_01_01_000001_create_cache_table.php`: cache and cache_locks (including throttling).
- `0001_01_01_000002_create_jobs_table.php`: jobs, job_batches, failed_jobs.

The subsequent `2026_11_05_020000_remove_unused_auth_scaffold_tables.php` cleanup
migration removes the unused, empty `jobs`, `job_batches`, `failed_jobs`, and
`password_reset_tokens` tables. It was applied after explicit user authorization.
It refuses to remove non-empty tables or run with a database queue connection.
Queues now use synchronous processing, and failed-job database storage is disabled.

Stage 2 additionally applies `2026_11_05_030000_create_pets_table.php` to create
`pets` with a unique owner foreign key. The current database has six tables:
`users`, `pets`, `sessions`, `cache`, `cache_locks`, and `migrations`.
Existing user and session records are preserved. Original
migration files remain intact; the cleanup migration's `down()` recreates the
four empty schemas. Restore those schemas before implementing database queues,
batch jobs, or password reset. No personal-access-token table was added.

## Verification

```powershell
# backend/; loads SQLite only for this test process, without changing php.ini:
php -d extension=pdo_sqlite vendor/phpunit/phpunit/phpunit
# If pdo_sqlite is globally enabled, php artisan test also works.

# frontend/:
npm.cmd run lint
npm.cmd run build
```

Backend suite: **30 tests, 270 assertions passed** with the current local origins. It covers successful registration,
hashing, duplicate/invalid emails, malformed field types, password strength/confirmation and byte limits,
correct/incorrect login, throttling, guest protection, logout, name-edit permissions,
credentialed CORS and HttpOnly/SameSite cookie attributes. Test setup refuses any
database except in-memory SQLite, runs normal migrations there and never resets MySQL.
Cleanup tests additionally verify preserved authentication tables, schema restoration,
and refusal to remove non-empty tables or tables configured for database queues.
Pet tests cover ownership isolation, immutable server fields, names/species,
unique-owner enforcement, an insert race, and cascading owner deletion.
The auth suite also checks that every configured frontend origin is recognized
by Sanctum, while untrusted origins remain excluded. Its assertion count varies
with the number of configured frontend origins.

`frontend/scripts/check-auth.mjs` adds real-browser integration verification. Start
both servers above, and a dedicated headless Chrome profile with remote debugging
on port 9223. Then, from the repository root:

```powershell
node frontend/scripts/check-auth.mjs
```

To repeat against a configured network origin in PowerShell:

```powershell
$env:LEARNMATE_TEST_ORIGIN = "http://<your-LAN-IP>:5173"
node frontend/scripts/check-auth.mjs
```

Use an isolated Chrome profile: this script registers a uniquely named
`qa-auth-...@example.test` account with an in-memory random password. It intentionally
retains that QA record in MySQL rather than deleting database data. It verifies
actual cookie-based requests through the same-origin development proxy, forgery
rejection and CSRF cookie expiration,
form errors, network failures, onboarding/pet naming, refresh persistence, login
redirects, logout, session rotation, private routes and rejection of forged demo
flags. The browser test blocks direct port 8000 access throughout, verifying that
the frontend proxy is sufficient. No credentials are logged or written to files. MySQL was queried separately
to confirm a registered QA account and a bcrypt hash were stored.

## Changed files

Backend is newly scaffolded. Focused implementation/configuration:
`app/Http/Controllers/Auth/SessionController.php`, `app/Providers/AppServiceProvider.php`,
`bootstrap/app.php`, `routes/web.php`, `routes/api.php`, `config/cors.php`,
`config/session.php`, `.env.example`, `composer.json` / `composer.lock`,
`tests/Feature/AuthenticationTest.php` and the standard scaffold migrations.

Frontend: new `types/auth.ts`, `services/api.ts`, `hooks/AuthContext.ts`,
`hooks/AuthProvider.tsx`, `hooks/useAuth.ts`, `components/AuthStatus.tsx`,
`.env.example`, and `scripts/check-auth.mjs`; updated `App.tsx`, `routes/AppRoutes.tsx`,
`pages/AuthPage.tsx`, `pages/PetSetupPages.tsx`, `pages/FeaturePages.tsx`,
`layouts/AppShell.tsx`, `hooks/DemoProvider.tsx`, `hooks/DemoContext.ts`,
`types/domain.ts`, and `.gitignore`. Root `.gitignore` excludes tool/cache artifacts.
No CSS, card layout, background artwork or pet animation implementation was changed.
