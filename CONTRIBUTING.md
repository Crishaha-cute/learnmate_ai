# Contributing to LearnMate AI

Use one monorepo for `frontend/` and `backend/`. Read [AGENTS.md](AGENTS.md) and
follow the [README setup](README.md). Each teammate uses their own local `.env`,
app key, and MySQL database. Credentials and private documents are not team assets.

## Clone and configure

After accepting your invitation and authenticating with GitHub:

```powershell
git clone https://github.com/Crishaha-cute/learnmate_ai.git learnmate-ai
cd learnmate-ai
git remote -v
git switch main
git pull --ff-only origin main
```

Follow README to install locked dependencies, copy safe environment examples without
overwriting existing files, configure your local database, generate your own app key,
and migrate. Start frontend and backend separately.

If Git asks for an author identity, configure your own name and email locally
(a GitHub-provided no-reply email is also suitable):

```powershell
git config user.name "Your Name"
git config user.email "you@example.com"
```

Use Git Credential Manager or SSH; never save tokens in files or clone URLs.

## Branches and ownership

`main` holds reviewed stable code. Discuss or assign a task before starting,
especially when teammates are changing the same routes, migrations, or components.

```powershell
git switch main
git pull --ff-only origin main
git switch -c feature/pet-management
```

Suggested names: `feature/authentication`, `feature/pet-management`,
`feature/study-materials`, `feature/ai-study-generator`, `feature/quizzes`,
`feature/flashcards`. `fix/description` and `docs/description` are also useful.

## Commit and push

Stage only the intended change and inspect it before committing:

```powershell
git status
git diff
git add frontend/src/pages/QuizzesPage.tsx
git diff --cached --check
git diff --cached
git commit -m "feat: improve quiz setup"
git push -u origin feature/pet-management
```

The path and message are examples; select your actual files and describe their
behavior. Include corresponding migrations, safe examples, tests, and docs. Commit
lockfiles with manifest changes. Do not include generated files or unrelated refactors.

## Pull requests and review

1. After pushing, open **Compare & pull request**, or **Pull requests → New pull request**.
2. Choose base `main` and your feature branch as compare. Use a draft PR for unfinished work.
3. Explain the problem and changed behavior, link the task, and fill in the PR template.
4. List checks actually run. Add mobile/desktop screenshots without private user data
   for UI changes. Document environment variable names and migrations, not secret values.
5. Request a teammate's review and address comments with normal follow-up commits.
6. Merge only after review and applicable checks. Do not bypass review with direct
   feature commits to `main` or force-push.

Reviewers check behavior, ownership/validation, mobile and keyboard use, migration
safety, honest loading/error/empty states, and verification evidence. Laravel owns
production authentication, authorization, rewards, and private data access.

Repository protections can be recommended to the owner; do not change settings,
permissions, or branch policies without approval.

## Update your branch

Commit your work first, then merge the current stable code into your feature branch:

```powershell
git switch feature/pet-management
git fetch origin
git merge origin/main
# Resolve any conflicts and run checks.
git push origin feature/pet-management
```

This preserves history and requires no force-push. After your PR merges, switch to
`main` and run `git pull --ff-only origin main` before starting another branch.
If that refuses because `main` diverged, inspect `git log --oneline --graph --all`
and coordinate with the owner rather than resetting it.

## Merge conflicts

1. Run `git status` and open each conflicted file.
2. Compare both changes and discuss overlaps. Preserve the required behavior and
   remove conflict markers; do not blindly keep one entire side.
3. Resolve dependency manifests together and regenerate lockfiles using the package
   manager. Keep migrations additive and uniquely named; do not rewrite migrations
   already applied by teammates.
4. Run relevant tests and lint/build, then inspect the resolved diff.
5. `git add path/to/resolved-file`, run `git commit` to finish the merge, and push normally.

If the merge is unclear, inspect any work you need to preserve before using
`git merge --abort` to return to the pre-merge state. Never delete work, reset
history, or force-push to make a conflict disappear.

## Validation

Frontend changes: `npm.cmd run lint` and `npm.cmd run build` from `frontend/`.
Relevant backend changes: `php vendor/phpunit/phpunit/phpunit` and
`php vendor/bin/pint --test` from `backend/`. Tests require in-memory SQLite; see
README for the Windows extension flag. Verify the changed user flow and error states.

Docs/ignore-only changes should verify links, command paths, and staged contents
without changing application behavior to simplify setup.

## Secrets and tracked-file mistakes

Ignore rules do not untrack files already in Git. If `backend/.env` was mistakenly
tracked, remove only its index entry while keeping the local copy:

```powershell
git rm --cached -- backend/.env
git add .gitignore
git diff --cached --stat
git commit -m "chore: stop tracking local environment"
```

Use the precise affected path. For an accidentally tracked generated directory,
`git rm -r --cached -- frontend/node_modules` also keeps local files. Never substitute
plain `git rm`. These are recovery instructions, not routine setup steps.

Untracking does not erase earlier commits. If a real credential was committed,
notify the owner privately, revoke/rotate it, and coordinate any history cleanup
before further publication. Do not paste secrets in issues, PRs, or screenshots.
See [GitHub's sensitive-data guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

No repository-wide application license has been selected by this setup. Ask the
owner before redistributing the application or artwork; third-party licenses remain
governed by their own terms.
