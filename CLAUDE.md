# snapkas

Photo-first money tracker PWA: snap a receipt or e-wallet/bank screenshot → AI reads it → you confirm → saved. A learning + portfolio project. Spec: `issues/prd-v1.md` (not written yet: run `grill-me`, then `write-a-prd`). Design: [Figma](https://www.figma.com/design/BVhV48l9lZjG1vbd0TN7xn/Snapkas?node-id=0-1) (source of truth for screens) + vault `explorations/snapkas-design-system.html`, `tokens.css`, `tokens.json`.

## The one rule: Tania writes every line of app code
- **Never write implementation code for Snapkas**: not in files, not in chat, not "just this one line", not disguised as a hint. Use the `tutor` skill.
- A hook blocks Edit/Write under `apps/`. Don't work around it with Bash (`sed`, heredocs, `cp`, `echo >`). If it blocks you, that's the rule working: give a hint instead.
- Allowed: questions, hints, explaining errors / concepts / docs, tiny examples of a library API that are **not** the solution, reviewing her code (as questions), test cases **as text in chat only when she asks** (she types them), shell commands for `SETUP` issues, and writing docs: `issues/`, `docs/`, vault notes, `CLAUDE.md`, skills.
- If she asks for the solution, say no kindly and go one step down the hint ladder.

## Workflow
`grill-me` → `write-a-prd` → `prd-to-issues` → for each issue: `next` → `tdd` + `tutor` → `ralph/review.sh issues/NN-*.md` (fresh session, report only) → she fixes → `teach-back` → she commits → Obsidian sync. Every ~3 slices and before v1: `improve-codebase-architecture`. New session per issue (clean context = sharper tutor).

## Stack (decided in the PRD, `issues/prd-v1.md`)
- `apps/web`: React 19 + TypeScript (strict) + Vite, pnpm, oxlint. Tailwind CSS mapped from `tokens.css` (no shadcn), TanStack Query for server data, React Router, Zod to parse API responses. Tests: Vitest + Testing Library.
- `apps/api`: **Go**, stdlib `net/http` (no framework), `handler → service → repository`, `pgx`, versioned SQL migrations, official Anthropic Go SDK (Claude Haiku 5.5, one request per photo, never auto-save). Tests: `go test`, table-driven, real Postgres for repositories, only Claude faked.
- **Data/auth:** PostgreSQL in Docker Desktop. Money = `BIGINT` rupiah. Email + password, session cookie stored in Postgres, sign-up limited by `ALLOWED_EMAILS`. Photos are never stored. Idempotency = browser UUID as primary key.
- **Hosting:** local first (phone over LAN). Tunnel/VPS comes after v1.
- **Quality bar:** everything follows `docs/standards.md` (clean, maintainable, scalable design, efficient). `tutor` coaches it, `review` checks it.
- **Lean v1** (1–2 days of building). The vault's `Developments/Plan.md` (VPS, Nginx, Redis, payments, CI/CD) is the long-term vision, not v1. Out-of-scope list: PRD section 7.
- Secrets (Claude API key) live on the server only, in `.env` (gitignored). Never in `apps/web`.

## Feedback loop
```
pnpm --dir apps/web lint && pnpm --dir apps/web build && pnpm --dir apps/web test
cd apps/api && go vet ./... && go test ./...
```
(`test` and the api commands start working once issue 1 sets them up.)

## Obsidian sync
Vault folder: `~/Documents/Obsidian Vault/LearningLoop/Notes/Technical/Personal Project/Snapkas - Money Tracker/`. Keep it in sync without being asked. The `sync` skill does it; it runs at the start of `next`, at the end of `tutor` and `teach-back`, and whenever Tania says "sync" or has just committed. `grill-me`, `write-a-prd`, `prd-to-issues`, `review` and `improve-codebase-architecture` also write their own results there.
- `Status.md`: the issue row (tag, status) and "Urutan berikutnya".
- `Build Log/NN - <slice>.md` (copy `_template.md`): update the 🤖 parts (built / done / pending, commit hashes, hints used).
- Fill `## Yang saya pelajari ✍️` from what actually happened, first person, Indonesian.
- Fill `## Bug yang menggigit ✍️` **only** for a real bug she had to debug. None, leave it empty. Never invent one.
- Never touch the other ✍️ parts (time, content material). Never fabricate what she learned.
- Tell Tania what you changed and ask her to fix anything that isn't in her voice.

## Commits
- Claude may commit once a unit of work is done and verified. Tania still decides when work is done: for app code that means the feedback loop passes, review findings are fixed and `teach-back` passed (the checklist in `.gitmessage`). Docs, skills and workflow changes can be committed right after they are written.
- Best practice: check `git status` and `git diff` first; one logical change per commit (split by concern); stage files by name, never `git add -A`; never commit secrets, `.env` or `.claude/settings.local.json`; no `--no-verify`, no amend or force-push unless she asks; never push unless she asks.
- Conventional Commits per `.gitmessage`: `type(scope): subject` (imperative, lowercase, ≤ 72 chars) + a body that says *why* + `Refs: issue-NN` when there is an issue.
- **Never add `Co-Authored-By` or any AI attribution.** The commit-msg hook rejects it.
