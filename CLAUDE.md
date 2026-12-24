# snapkas

Photo-first money tracker PWA: snap a receipt or e-wallet/bank screenshot → AI reads it → you confirm → saved. A learning + portfolio project. Spec: `issues/prd-v1.md`. Design: [Figma](https://www.figma.com/design/BVhV48l9lZjG1vbd0TN7xn/Snapkas?node-id=0-1) (source of truth for screens) + vault `explorations/snapkas-design-system.html`, `docs/design/tokens.css`, `tokens.json`.

## Who builds what
A software factory builds snapkas: tickets are GitHub issues, and agents on GitHub Actions build, test and review them (`docs/factory.md`, `docs/issue-tracker.md`). Claude may write app code, in the factory and in local sessions. Only Tania starts a ticket, merges and deploys. Tania's Go learning happens in another project.

## Workflow
`grill-me` → `write-a-prd` → `prd-to-issues` → Tania labels one ticket `ready-for-agent` → read the QA and review comments → merge → `sync`. Every ~3 slices and before v1: `improve-codebase-architecture`.

## Stack (decided in the PRD, `issues/prd-v1.md`)
- `apps/web`: React 19 + TypeScript (strict) + Vite, pnpm, oxlint. Tailwind CSS mapped from `tokens.css` (no shadcn), TanStack Query for server data, React Router, Zod to parse API responses. Tests: Vitest + Testing Library.
- `apps/api`: **Go**, stdlib `net/http` (no framework), `handler → service → repository`, `pgx`, versioned SQL migrations, Claude Haiku through the Claude Code CLI on the maintainer's subscription, no API key (one run per photo, never auto-save). Tests: `go test`, table-driven, real Postgres for repositories, only Claude faked.
- **Data/auth:** PostgreSQL in Docker Desktop. Money = `BIGINT` rupiah. Email + password, session cookie stored in Postgres, sign-up limited by `ALLOWED_EMAILS`. Photos are never stored. Idempotency = browser UUID as primary key.
- **Hosting:** local first (phone over LAN). Tunnel/VPS comes after v1.
- **Quality bar:** everything follows `docs/standards.md` (clean, maintainable, scalable design, efficient). The factory Reviewer checks it.
- **Lean v1** (1–2 days of building). The vault's `Developments/Plan.md` (VPS, Nginx, Redis, payments, CI/CD) is the long-term vision, not v1. Out-of-scope list: PRD section 7.
- Secrets live on the server only, in `.env` (gitignored). Never in `apps/web`. The API needs `claude` installed and signed in on the same machine, so hosting it elsewhere needs a new decision.

## Feedback loop
`make db && make check`. `make migrate` needs `DATABASE_URL` set.

## Obsidian sync (local sessions only)
Vault folder: `~/Documents/Obsidian Vault/LearningLoop/Notes/Technical/Personal Project/Snapkas - Money Tracker/`. The `sync` skill keeps `Status.md` and `Build Log/` up to date. Never write the ✍️ parts: they are Tania's own words.

## Commits
- Claude may commit once a unit of work is done and verified with the feedback loop.
- Best practice: check `git status` and `git diff` first; one logical change per commit (split by concern); stage files by name, never `git add -A`; never commit secrets, `.env` or `.claude/settings.local.json`; no `--no-verify`, no amend or force-push unless she asks; never push unless she asks.
- Conventional Commits per `.gitmessage`: `type(scope): subject` (imperative, lowercase, ≤ 72 chars) + a body that says *why* + `Refs: issue-NN` when there is an issue.
- **Never add `Co-Authored-By` or any AI attribution.** The commit-msg hook rejects it.
