# Snapkas code standards

The quality bar for everything Tania writes. `tutor` coaches toward it, `tdd` protects it, `review` checks it, `improve-codebase-architecture` audits it.

**Principle: scalable design, not scaled infrastructure.** Structure code so it can grow (layers, indexes, pagination, stateless API). Do not build the growth yet (no queues, caches, microservices, extra abstractions) until a real need shows up. Measure before optimizing, but never ship a known-bad pattern (N+1 queries, unbounded lists, giant uploads).

Each rule is tagged **[now]** (do it in v1) or **[later]** (do it when it grows). Anything not listed is a judgment call: name the trade-off, then she decides.

## Both sides
- **[now]** Names say what a thing is or does. A function does one job. Small interface, real behaviour behind it (deep modules).
- **[now]** Validate at the boundary (HTTP in, AI output, form input). Inside the boundary, trust the types.
- **[now]** Handle every error: no swallowed errors, no empty `catch`. Messages say what failed and with what input.
- **[now]** No magic numbers or strings: named constants (limits, category names, model name).
- **[now]** No dead or commented-out code. Comments explain *why*, never *what*.
- **[now]** Money is an integer of the smallest unit (or the PRD's decimal type). Formatted only at the edge, in one place.
- **[now]** One source of truth for each fact (a type, a schema, a formatter). Duplication is a smell once it appears the third time.

## Backend (Go)
- **[now]** Layers: `handler` (HTTP only: decode, call, encode) → `service` (business rules) → `repository` (SQL only). Handlers never contain SQL or rules.
- **[now]** Interfaces are defined where they are *used* (the consumer), kept small, and only when there is a second implementation or a test needs a fake edge. Accept interfaces, return structs.
- **[now]** `context.Context` is the first parameter and flows into every DB and Claude call. Outbound calls have timeouts.
- **[now]** Wrap errors with `%w`; use sentinel or typed errors for cases callers branch on; map errors to HTTP status in **one** place.
- **[now]** Parameterized SQL only, never string-built. Migrations are versioned files. Every query is scoped by the logged-in `user_id`.
- **[now]** Multi-write operations in one transaction.
- **[now]** Indexes for the queries you actually run (e.g. `(user_id, date)`); list endpoints paginate; no query inside a loop (N+1).
- **[now]** Config from env, validated at startup (fail fast). Secrets never logged. Request body size limited (photos!).
- **[now]** Stateless API: session lives in the DB, not in memory, so a second instance would just work.
- **[now]** Table-driven tests through the public interface; fake only the edges (Claude, clock).
- **[later]** Graceful shutdown, structured logging with request IDs, rate limiting, idempotency keys (Redis only when the PRD says so).

## Frontend (React + TypeScript)
- **[now]** `strict` TypeScript, no `any` without a written reason. Parse API responses at the boundary (schema) instead of casting.
- **[now]** Organize by feature (`features/transactions/…`), not by file type. Shared UI stays small and generic.
- **[now]** Separate *data* (hooks / API layer) from *presentation* (components that take props). Components don't know URLs or response shapes.
- **[now]** Server data goes through one fetching layer (the PRD picks it), not scattered `useEffect` + `useState`. Derive state instead of copying it; effects are for syncing with the outside world only.
- **[now]** Every screen has loading, empty and error states. Forms are labelled; controls work with keyboard; use semantic elements and roles.
- **[now]** Resize photos client-side before upload. Stable `key`s, never array index for reorderable lists.
- **[now]** Colours, spacing and type come from `tokens.css`, not hard-coded values.
- **[later]** `memo` / `useMemo` / `useCallback` only after measuring a real problem. Route-level code splitting once the bundle grows.

## What review checks that is *not* a style opinion
Correctness against the issue, security and privacy, money handling, tests for each behaviour, and the **[now]** rules above. **[later]** items are never "must fix".
