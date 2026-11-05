# LearnMate AI — Codex Project Instructions

## Project mission
LearnMate AI is a mobile-first AI-assisted learning web application. Students can manage study materials, generate quizzes and flashcards, ask an AI tutor questions, and grow a virtual pet through genuine learning progress. Tagline: **Study Smarter. Grow Together.**

## Repository and technology
- Inspect the repository before making assumptions. The expected layout is `frontend/` (React, TypeScript, Vite, Tailwind CSS, React Router) and `backend/` (Laravel REST API, MySQL, Laravel Sanctum), but directories or dependencies may not yet exist.
- Local development uses Windows, Laragon, PHP/Composer, Node/npm, and MySQL.
- Follow existing conventions and versions. Do not upgrade frameworks, introduce libraries, or replace infrastructure without a concrete need.
- Read any more-specific `AGENTS.md` in the directories you edit.

## Current priorities
1. Secure, working email/password authentication with persistent server-side sessions.
2. Persistent user and pet profiles.
3. Study material management.
4. AI-powered learning tools.
5. Quiz history, XP, quests, and progress tracking.

Do **not** implement future features during an authentication-only task.

## Non-negotiable development rules
- **Inspect first:** locate current routes, screens, auth state, API clients, migrations, tests, and pet onboarding before editing.
- **Preserve UI:** do not redesign login, registration, onboarding, dashboard, or pet screens unless explicitly requested. Preserve responsive behavior and existing pet artwork/animations.
- **Preserve data:** never drop or reset tables, delete user data, or run destructive commands without explicit approval. Use additive migrations.
- **Small changes:** edit only the files needed for the task. Avoid unrelated refactors.
- **No fake functionality:** no hardcoded authenticated user, mock success response, fake XP, or buttons that claim to work without a real action.
- **Keep secrets safe:** never commit `.env`, API keys, passwords, OAuth secrets, or session credentials. Update `.env.example` with placeholders when necessary.
- **Verify:** run relevant tests, TypeScript checks, lint, and build where available. Clearly report failures and commands not run.

## Authentication architecture
- Use Laravel Sanctum's **stateful SPA session/cookie authentication**, not browser-stored bearer tokens, for the first-party React web frontend.
- The browser must send credentials and CSRF headers. Initialize Sanctum's CSRF cookie before register/login as needed.
- Ensure the frontend and backend use compatible origins and a shared top-level domain for cookie-based SPA authentication. For local development, use `localhost` consistently rather than mixing it with `127.0.0.1`.
- Configure `statefulApi()` in Laravel middleware and CORS with explicit frontend origin(s) and credential support.
- Use Laravel's session-enabled routes for registration, login, and logout; use `auth:sanctum` for protected API endpoints such as `/api/user`.
- Registration: validate name, unique email, password confirmation, and a strong password policy; hash passwords using Laravel's supported hashing system.
- Login: validate credentials, use Laravel's authentication guard, regenerate session after successful login, and apply login throttling.
- Logout: invalidate the session and regenerate the CSRF token.
- Return consistent JSON errors with appropriate HTTP statuses (401, 419, 422, 429 as applicable). Do not leak whether an email exists in login errors.
- Protect private API routes on the server. Client-side route guards are UX only, not security boundaries.
- Do not store passwords, session cookies, access tokens, or sensitive credentials in localStorage/sessionStorage.
- Restore auth state on app startup by fetching the authenticated user; handle loading, expired sessions, and network errors correctly.

## Frontend behavior
- Reuse existing React components, routes, and form validation patterns.
- Show field-level validation errors, submit loading states, and accessible feedback.
- Disable duplicate submissions and prevent redirect loops.
- Preserve the established flow: Welcome → Onboarding → Register/Login → Choose Pet → Name Pet → Dashboard. Returning users with a saved pet go to Dashboard; users without a pet go to pet setup.
- Do not assume pet selection is persisted on the server until a backend pet endpoint exists. Explicitly identify that integration gap rather than claiming it works across devices.
- Use environment variables for API base URLs (`VITE_` variables are public; never put secrets in them).

## Backend and database
- Use Laravel validation, controllers/services where justified, Eloquent, migrations, and framework security features.
- Avoid duplicating existing migrations or auth endpoints.
- Prefer API responses with predictable shapes and meaningful error messages.
- Use MySQL for persistent application data; do not use localStorage as the source of truth for authenticated user accounts.
- For local setup, document necessary environment variables without hardcoding real passwords.

## Testing and acceptance criteria
For authentication tasks, test or provide reproducible verification for:
1. New registration creates one user record.
2. Duplicate email and invalid form values are rejected.
3. Correct credentials authenticate; incorrect credentials do not.
4. A page refresh preserves a valid session.
5. Unauthenticated requests to protected endpoints return 401.
6. Logout ends the session and protected endpoints become inaccessible.
7. CSRF, CORS, and cookies work for the configured development origins.
8. Existing onboarding, pet selection, and navigation remain intact.

## Working method and handoff
1. Summarize what already exists and what is missing.
2. Implement the smallest complete vertical slice.
3. Run available checks and fix regressions.
4. Report changed files, commands run, test outcomes, configuration needed, and known limitations.
5. Ask before destructive operations or major architectural changes.
