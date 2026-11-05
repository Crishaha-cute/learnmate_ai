# Stage 2: persistent virtual pets

Each authenticated user can own one pet in MySQL. Existing layouts, routes,
animation assets, cookie authentication and the development API proxy remain intact.

## Schema and models

`backend/database/migrations/2026_11_05_030000_create_pets_table.php` creates:

- `id`: unsigned bigint primary key.
- `user_id`: unique foreign key to `users.id`, with cascading deletion.
- `species`: string, validated against cat, dog, fox, dragon, rabbit, owl.
- `name`: varchar(20), validated as a trimmed string of 1-20 characters.
- `level`: unsigned integer, server default 1.
- `xp`: unsigned integer, server default 0.
- `created_at`, `updated_at` timestamps.

`User::pet()` is hasOne; `Pet::user()` is belongsTo. Pet mass assignment permits
only species/name. Creation assigns the owner through the authenticated user's
relation and explicitly sets level/XP. The database unique index is the final
arbiter if requests race; duplicate-key violations become 409 rather than 500.
The migration was applied without deleting or changing existing users or sessions.

For another installation, run from backend/:

```powershell
php artisan migrate
```

## Authenticated API

All endpoints are inside `auth:sanctum` and use the existing session/CSRF stack.
Development requests go through `/backend` on the frontend origin.

| Endpoint | Input | Responses |
| --- | --- | --- |
| GET /api/pet | none | 200 with `{ "pet": null }` or `{ "pet": { ... } }` |
| POST /api/pet | species, name | 201 created; 409 already owns a pet; 422 invalid input |
| PATCH /api/pet | name only | 200 renamed; 404 no pet; 422 invalid/prohibited input |

Guests receive 401. Invalid requests without CSRF or verified same-origin browser
metadata receive 419 through Laravel's request-forgery middleware. Returned pet
fields are id, species, name, level, xp, created_at and updated_at; no owner id is
needed by the browser. Every lookup is scoped to the current user's relation.
There are no `/api/pet/{id}` endpoints.

Both mutations reject client-supplied id, user_id, level, xp and timestamps,
including null/empty values. PATCH also rejects species. Names/species are validated
on the server even if the client bypasses its form. No XP-award, pet-deletion,
species-change, or multiple-pet endpoint was introduced.

## Frontend integration

`types/pet.ts` and `services/pets.ts` define the typed API contract. The existing
DemoProvider is now a compatibility adapter for server pets. Dashboard, My Pet,
study screens and animations keep using the same presentation profile, with
species, name, level and XP supplied by Laravel. Its authentication flag continues
to derive from AuthContext, never from storage.

Pet loading has its own retryable state so a failed fetch cannot be mistaken for
an empty account. Authenticated login/register redirects wait for this check.
New users choose a species and name, then POST on the existing naming screen;
the dashboard opens only after persistence succeeds. Save errors retain their
input. Existing users can rename through Profile or the naming screen using PATCH.
The selection route remains accessible but locks species once a pet is saved.

Old browser pet records are retained without alteration. If the server has no pet,
their species/name can prefill an onboarding draft after matching the authenticated
account. Users confirm that draft before a server pet is created. Local level/XP
are never imported. Unfinished species/name drafts may use account-scoped
sessionStorage; they cannot unlock the dashboard or grant ownership.

Saved pets survive browser-storage clearing, logout/login, and use on another
device after authentication. Clearing local study data leaves the server pet intact.
Care timestamps, room themes, study materials and demo coins remain local prototype
state. XP/level start at 0/1 and have no client-editable progression endpoint yet.

## Verification

```powershell
# backend/
php -d extension=pdo_sqlite vendor/phpunit/phpunit/phpunit
# frontend/
npm.cmd run lint
npm.cmd run build
```

Backend: **30 tests / 270 assertions pass** with the current origin list, including previous authentication and
cleanup tests. Pet coverage includes guests, empty state, all six species, name
boundaries, malformed input, protected fields, user isolation, missing-id routes,
database uniqueness, a competing insert between existence check and save,
rename preservation of server XP/level, and owner deletion cascading only its pet.
All automated database tests refuse to operate outside in-memory SQLite.

`frontend/scripts/check-auth.mjs` verifies the full flow against MySQL in an isolated
Chrome profile with direct browser access to backend port 8000 blocked. It checks
pet-save failures/retry, onboarding, duplicate requests, ownership/reward rejection,
local-pet tampering, server-backed renaming to a one-character name, failed pet
fetch/retry, persistence after clearing storage and logging in again, locked
species, and preservation when local study data is cleared. It also reruns the
existing auth and protected-route checks. QA accounts/pets are intentionally
retained; no existing records are deleted. See AUTHENTICATION.md for its setup.

MySQL inspection confirmed varchar(20), unsigned level/XP defaults, a unique
user_id index and cascading foreign key. Frontend lint/build also pass.
