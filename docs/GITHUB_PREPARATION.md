# GitHub preparation handoff

## Repository status

- There was no Git repository at the project root, in `frontend/`, or in `backend/`,
  and no nested Git markers were found in the inspected project tree.
- Initialized one repository at `C:\laragon\www\learnmate-ai`, on **main**.
- Both applications belong to that single repository. No existing history was reset
  or replaced; the first commit is left for the owner.
- Origin: `https://github.com/Crishaha-cute/learnmate_ai.git`.
- The remote advertised no heads or HEAD commit when inspected on November 5, 2026.
- **GitHub currently reports this repository as public.** No files have been pushed
  by this preparation, and no GitHub settings or permissions have been changed.

## Make the destination private before uploading

The intended destination is private, so change its visibility before the first push:

1. Open [the repository](https://github.com/Crishaha-cute/learnmate_ai).
2. Open **Settings → General** and locate **Change repository visibility** in the
   **Danger Zone**.
3. Choose **Private**, review GitHub's effects, and confirm the repository name.
4. Verify the repository is labeled Private before running the push command below.

These are owner instructions, not actions performed by the preparation.
[GitHub visibility documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).

## Preparation changes

- Root `.gitignore`: shared exclusions for dependencies, environment secrets, keys,
  database exports, builds, caches, runtime data, uploads, IDE state, and test tools.
- Root `.gitattributes`: consistent text line endings across operating systems;
  raster artwork and other binary assets remain binary.
- `backend/storage/app/.gitignore`: removed the scaffold's private-directory
  exception so even private-storage placeholder files stay outside the index.
- `README.md`: actual features, Windows 11/Laragon installation, environment/database
  setup, servers, migrations, tests, and troubleshooting.
- `CONTRIBUTING.md`: feature branches, commits, pushes, PRs, reviews, updates,
  merge conflicts, and safe untracking instructions.
- `.github/PULL_REQUEST_TEMPLATE.md`: concise change/validation/setup notes for reviews.
- `backend/.env.example`: explicit local database credential placeholders and app-key
  guidance, plus a commented backend-only placeholder for planned Gemini work.
- `frontend/.env.example`: public Vite configuration and a no-secrets reminder.
- This handoff. Existing `.env` files, app source, dependency versions/lockfiles,
  database records, private uploads, and application behavior were preserved.

## What is included and excluded

Included: React/TypeScript/CSS source and routes; Laravel app/config/controllers/routes;
migrations, factories, seeders and tests; package/composer manifests and lockfiles;
the actual pet assets and app images; AGENTS files; safe environment examples;
docs and scaffold `.gitignore` placeholders needed to recreate runtime directories.

Excluded: all `node_modules/` and `vendor/`; `.env` and non-example variants;
credential/key files; frontend builds and Vite cache; Laravel bootstrap/runtime
caches, logs, sessions and generated data; all private uploaded materials;
database files/dumps/backups; `.tools/` screenshots, fixtures, browser profiles and
local audit snapshots; machine-specific IDE/OS files. Runtime `.gitignore`
placeholders are included, but no content under private storage is included.

Source-control exclusions do not replace private-storage authorization, backups,
or careful review. Do not use `git add -f` for local secrets or uploaded data.

## Initial commit and first push

The reviewed files are staged, but **not committed or pushed**. From the repository
root, first inspect:

```powershell
cd C:\laragon\www\learnmate-ai
git -c safe.directory=C:/laragon/www/learnmate-ai status
git -c safe.directory=C:/laragon/www/learnmate-ai remote -v
git -c safe.directory=C:/laragon/www/learnmate-ai diff --cached --stat
git -c safe.directory=C:/laragon/www/learnmate-ai diff --cached --check
```

If necessary, configure your own Git identity as described in CONTRIBUTING.md.
After reviewing the staged changes and confirming the GitHub destination is private:

```powershell
git -c safe.directory=C:/laragon/www/learnmate-ai commit -m "chore: initialize LearnMate AI monorepo"
git -c safe.directory=C:/laragon/www/learnmate-ai ls-remote --heads origin
# If the remote is still empty and private:
git -c safe.directory=C:/laragon/www/learnmate-ai push -u origin main
```

No `git remote add` is needed on this prepared workspace: origin is already set.
Do not overwrite it. If someone has initialized the remote since the inspection,
stop and coordinate its existing history before uploading. Do not force-push or
discard the other commits. A rejected push is a reason to inspect, not overwrite.

The sandbox-created Git metadata has a different Windows owner from the project
folder. Windows denied an attempt to align its ownership, so this prepared workspace
uses the command-scoped exception shown above. No global Git trust setting was
changed. Teammates' new clones under their own accounts should not need it. Never
trust every directory with a wildcard to bypass ownership checks.

## Invite teammates

After the private repository is populated:

1. Open repository **Settings**.
2. Under **Access**, choose **Collaborators**, then **Add people**.
3. Enter the teammate's GitHub username, verify the intended account, and send the
   repository invitation.
4. Have them accept the invitation, then follow the README clone/setup instructions.

Use individual GitHub accounts, not a shared password. Organization repositories
can use team-based access as appropriate. PR review and branch protections are
recommended for `main`; no settings or rules were automatically configured.
[GitHub collaborator documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository).

## Teammate checklist after cloning

1. Read README and AGENTS.md; install the stated PHP/Node/MySQL tools.
2. Run `npm.cmd ci` in `frontend/` and `composer install` in `backend/`.
3. Copy each safe environment example only if that local `.env` does not exist.
4. Create a personal local database, configure credentials, and generate a new
   local Laravel app key once. Never copy the owner's app key or data.
5. Run `php artisan migrate` on the personal database and the documented tests.
6. Start Laravel and Vite in separate terminals and open `localhost:5173`.
7. Update local `main`, create a `feature/*` branch, and submit changes through a PR.

See CONTRIBUTING.md for precise commands. If a sensitive file is ever tracked,
`git rm --cached -- exact/path` preserves the local copy. That does not remove it
from earlier history: exposed credentials need revocation/rotation and any history
cleanup needs coordination. No such previous local history existed here.

## Verification record

Verified on November 5, 2026:

- **208 files staged**: 121 frontend files, 76 backend files, and 11 shared
  documentation/configuration files. This includes all six migrations and all 30
  species/action WebP pose assets. No submodules or unexpected symlinks are staged.
- Scanned all **170 staged text blobs** for common credential/key patterns and
  exact reuse of sensitive values from local environments: no findings. Local
  secrets themselves were not printed or copied to this report.
- All **22 ignore checks** passed, including local environments, dependencies,
  builds, caches, logs, private uploads (also hidden files), keys, and database dumps.
- No private-storage files, real `.env` files, dependency directories, runtime data,
  or `.tools` artifacts are in the index. The largest staged files are legitimate
  app images; no staged file exceeds 5 MiB. Total contents are roughly 11 MiB.
- Source and asset hashes match the pre-preparation snapshot; existing local `.env`
  hashes match too. No original project files were deleted, application code was
  not changed, and no live database migration/reset was run for this preparation.
- New documentation's local links were checked and resolve.
- `npm.cmd run lint` and `npm.cmd run build`: passed.
- `composer validate --strict --no-check-publish` and
  `composer check-platform-reqs`: passed. Composer's Git discovery used a process-only
  exception for this exact workspace; no global setting was changed.
- Laravel tests: **55 passed, 483 assertions**, using isolated in-memory SQLite.
- `git status` and the complete staged file list/statistics were inspected.
  No local commits, GitHub pushes, invitations, or remote setting changes were made.

`git diff --cached --check` reports **four pre-existing whitespace findings**:
trailing whitespace in `backend/resources/views/welcome.blade.php` at lines 177,
189, and 201, plus a blank line at the end of `frontend/src/index.css` at line 478.
They were left untouched to preserve the application files; this check is not
reported as passing. They do not indicate staged secrets or private uploads.

The detailed local audit snapshots are under ignored `.tools/` paths, not staged.
Heuristic secret scanning supplements, but does not replace, review of the actual
first-commit diff. The remaining publishing prerequisite is the owner's change of
GitHub visibility from public to private.
