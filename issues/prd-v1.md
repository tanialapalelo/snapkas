# Snapkas v1: PRD

Status: agreed in `grill-me` (2026-12-05) and the module review in `write-a-prd`. Design: [Figma](https://www.figma.com/design/BVhV48l9lZjG1vbd0TN7xn/Snapkas?node-id=0-1). Quality bar: `docs/standards.md`.

**Changed 2026-12-25:** v1 now follows the mockups screen for screen. Added: day, week, month and year on Home with charts and the daily room; search and filters; the Report screen with a summary Claude writes from totals on request; savings goals. These override the "Parked in grill-me" lines for the savings goal, reports, and search and filters. Google login stays out. Also added: browser tests (`make e2e`), which section 6 had left out.

## 1. Problem

I get a receipt, a GoPay/OVO/bank transfer screenshot or a QRIS payment on my phone, and I never record it. Typing each one into a spreadsheet or app is slow enough that I stop after a few days. So I don't know where my money went this month or what I have left.

## 2. Solution

Snapkas is a photo-first money tracker. I snap or drop several receipts and e-wallet/bank screenshots. The server asks Claude Haiku to read each photo and return structured fields. I see one editable card per photo, fix anything doubtful, and tap Confirm. Only then is anything saved. A dashboard shows spent, income and what is left this month. Single user (me), runs locally in v1.

## 3. User stories

1. As a new user, I want to sign up with email and password, so that my data is mine.
2. As the owner, I want sign-up limited to emails in `ALLOWED_EMAILS`, so that nobody else can spend my Claude credit.
3. As a user, I want to log in and out with a session cookie, so that I stay signed in on my phone and laptop.
4. As a new user, I want default categories created at sign-up, so that day 1 needs no setup.
5. As a user, I want to pick photos from a file picker, so that I can add receipts from my phone gallery.
6. As a desktop user, I want to drag-drop or paste (`Cmd+V`) screenshots, so that adding is fast.
7. As a user, I want to add several photos at once, so that I can clear a backlog in one go.
8. As a user, I want each photo shown as its own card with pre-filled type, amount, merchant, date, category and source, so that I only correct, not type.
9. As a user, I want fields the AI doubted to be highlighted, so that I know what to check.
10. As a user, I want a failed photo to become a manual card, so that one bad photo doesn't block the others.
11. As a user, I want nothing saved until I tap Confirm, so that a wrong AI reading never touches my numbers.
12. As a user, I want a retry or double tap on Confirm not to create duplicates, so that my totals stay right.
13. As a user, I want to add a transaction manually, so that I can record cash or work without the AI.
14. As a user, I want income as a transaction type, so that "left" means something.
15. As a user, I want my transactions grouped by day and filtered by month, so that I can see what was saved.
16. As a user, I want to edit or delete a transaction, so that I can fix mistakes after saving.
17. As a user, I want a dashboard with spent, income, left (income − spent), my top 3 categories and recent transactions, so that I can answer "am I OK?" at a glance.
18. As a user, I want my photos not to be stored, so that receipts stay private (only the extracted fields are kept).
19. As a visitor, I want a landing page that explains "snap → done" with a sign-up button, so that I understand the product.

## 4. Implementation decisions

| Area | Decision | Why |
|---|---|---|
| Scope | Single user, runs locally, 1–2 days of building | Must finish and be usable at once |
| Web | React 19 + TypeScript (strict) + Vite, pnpm, oxlint | Already scaffolded |
| Web styling | Tailwind CSS, colours/spacing/type mapped from `tokens.css` into Tailwind `@theme`; components written by hand (no shadcn) | Fast to build; tokens stay the single source of truth |
| Web data | TanStack Query for all server data; React Router; Zod to parse every API response | One fetching layer, cache invalidation after confirm/edit/delete, no casts. No Zustand (no global client state in v1) |
| API | Go, stdlib `net/http` routing (no framework), `handler → service → repository` | Small, teaches the language, layers per standards |
| DB | PostgreSQL in Docker Desktop, `pgx`, versioned SQL migrations (`goose` or `golang-migrate`, chosen in issue 1) | ACID for money; no server setup |
| Money | Rupiah only, `BIGINT` in Postgres, `int64` (`Rupiah`) in Go, `number` of whole rupiah in TS, no currency column | Rupiah has no decimals: no floats, safe for large values |
| Auth | Email + password (argon2id or bcrypt), session cookie (`HttpOnly`, `SameSite=Lax`) with the session stored in Postgres; no JWT, refresh tokens or Google | Stateless API, least moving parts |
| Sign-up gate | Email must be in env `ALLOWED_EMAILS` | Protects Claude credit once deployed |
| AI call | Claude Haiku through the Claude Code CLI (`claude -p`) on the maintainer's own subscription, no API key (changed 2026-12-24). One run per photo, no tools, no saved session, image resized to about 1600 px, 2–3 in parallel, 60 s timeout | No extra cost; usage counts against the subscription limits |
| AI output | Structured JSON: `type` (expense/income), `amount`, `merchant`, `date`, `category`, `source` (GoPay, BCA…) + `doubtful: []` field names. Validated server-side by `extraction.Parse`; invalid → manual card. No Sonnet retry | Never trust model output; keep v1 cheap |
| Never auto-save | AI only returns a draft. A transaction exists only after the confirm request | AI can be wrong |
| Images | Processed in memory, never written to disk or storage | Privacy, no storage to build |
| Idempotency | Browser generates a UUID per card = transaction primary key; `INSERT … ON CONFLICT DO NOTHING` | Prevents double saves on retry, no Redis |
| Categories | Table `categories` per user (name, type, emoji, colour), seeded at sign-up; transactions hold a foreign key. No edit UI | Correct data model now; editing is trivial to add later |
| Wallets | None. `source` is free text from the AI, no balances | Multi-account is v2 |
| Pagination | Transaction list paginated; index `(user_id, date)`; every query scoped by `user_id` | Standards: no unbounded lists, no cross-user leaks |
| Config / secrets | Env validated at startup; Claude API key only in the API's `.env` (gitignored), never in `apps/web`; request body size limited | Fail fast, no leaks |
| Hosting | Local first. Phone uses the app over the LAN (`<input type=file capture>`). Cloudflare Tunnel / VPS comes after v1 works | Hosting doesn't change features |
| Routes | Landing at `/`, app at `/me/...` (target `snapkas.madebytl.com`) | Matches the design and the long-term plan |

## 5. Modules

### `apps/api`

| Module | Interface (one line) |
|---|---|
| `config` | `Load() (Config, error)`: reads env, fails fast on a missing or invalid value |
| `domain` | `Transaction`, `Category`, `User`, `Extraction` types and `Rupiah int64` |
| **`extraction`** (deep, tested) | `Parse(raw []byte, categories []Category) (Extraction, error)`: validates type, amount > 0, date, category ∈ user's list, doubtful names |
| `claude` | `Extractor.Extract(ctx, image) ([]byte, error)`: the only external edge, the only thing faked in tests |
| **`report`** (deep, tested) | `Summarize(txs, month) Summary`: spent, income, left = income − spent, top 3 categories |
| `auth` | `SignUp`, `Login`, `Logout`, `UserFromSession(ctx)`; checks `ALLOWED_EMAILS`, seeds categories |
| `transaction` | `Create` (idempotent on UUID), `List(month, page)`, `Update`, `Delete`, all scoped by `user_id` |
| `category` | `SeedDefaults(userID)`, `List(userID)` |
| `httpx` | Error → HTTP status mapping in one place, JSON helpers, body-size limit |
| `migrations/` | users, sessions, categories, transactions, index `(user_id, date)` |

### `apps/web`

| Module | Interface (one line) |
|---|---|
| **`lib/money`** (deep, tested) | `formatRupiah(n)`, `parseRupiah(str)`: the only place money is formatted or parsed |
| `lib/resizeImage` | `resize(file, maxPx) → Blob` before upload |
| `lib/api` | One typed fetch client; every response parsed with a Zod schema |
| `features/auth` | Sign-up and login forms, protected-route guard |
| `features/capture` | File picker, drag-drop, paste → queue of cards; 2–3 uploads in parallel; failure → manual card |
| `features/review` | One editable card per photo, doubtful fields highlighted, Confirm (UUID per card) |
| `features/transactions` | Day-grouped list, month filter, edit, delete, manual add |
| `features/dashboard` | Spent, income, left, top 3, recent |
| `features/landing` | Built last |

## 6. Testing decisions

- **Go:** `go test`, table-driven, through public interfaces. Repository tests run against a real Postgres in Docker. Only Claude is faked, using fixtures of real responses (including a malformed one). Most tests go to `extraction.Parse`, `report.Summarize`, idempotent `Create`, and "every query is scoped by `user_id`".
- **Web:** Vitest + Testing Library. Test `lib/money`, the review card (doubtful field shown, Confirm sends the card's UUID, a failed photo becomes a manual card) and the dashboard numbers rendered from a response.
- **No e2e in v1.** Tests go where a bug would cost money.
- **Feedback loop:**
  ```
  pnpm --dir apps/web lint && pnpm --dir apps/web build && pnpm --dir apps/web test
  cd apps/api && go vet ./... && go test ./...
  ```

## 7. Out of scope (definition of done)

v1 is done when issues 1…N pass the loop above and I use it on my own receipts. Not in v1:

**Parked in grill-me (v2):** live webcam capture · saving images (opt-in in Settings) · search and category filter · custom categories (edit UI) · savings goal · reports (donut by category, month-vs-month comparison; the dashboard's top 3 stays) · wallets / multi-account · multi-currency · duplicate-screenshot detection · Sonnet retry and a daily scan limit · open sign-up for everyone · Google login · budgets with alerts · recurring transactions · CSV export · Telegram/WhatsApp bot · shared household.

**From `Developments/Plan.md` (long-term vision):** VPS, Nginx reverse proxy, Certbot SSL, DNS · Docker Compose production setup and GHCR images · GitHub Actions CI/CD and zero-downtime deploy · Redis (rate limiting, idempotency keys, sessions) · JWT access + refresh-token rotation, Bearer tokens for mobile · rate limiting · freemium `subscriptions` table, quota middleware, Midtrans/Xendit payments · PDF export and analytics charts · `NUMERIC(19,4)` and `shopspring/decimal` (replaced by `BIGINT` rupiah) · Gin/Echo (replaced by stdlib) · Zustand, shadcn/ui, Dexie offline DB and offline queue · service worker / `vite-plugin-pwa` offline caching · automated daily Postgres backup · graceful shutdown, structured logging with request IDs.
