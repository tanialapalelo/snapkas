## Review: issue-01 (2026-12-20)
Verdict: 🟡 fix small things

Feedback loop: `pnpm lint && build && test` and `go vet ./... && go test ./...` all pass. `.env` is gitignored and only `.env.example` is tracked. No `Co-Authored-By` in the commits. Not verified by me: the browser check and goose up/down (the build log says you ran goose; the web page is not committed yet).

### Must fix
None in the code.

### Should fix
1. `apps/api/internal/httpx/httpx.go:14` the ping error is thrown away. `docs/standards.md` says no swallowed errors, and your own build log shows the cost: a 503 with no reason cost you a debugging session (port 5432 vs 5433). → The handler is the one place that knows *why* it answers 503. Hint: log the error on the server side (stdlib `log` is enough for v1). Do not put the DB error text in the response body: that leaks internals to whoever calls `/health`.
2. `httpx.go:13` `Ping(r.Context())` has no timeout. If Postgres hangs instead of refusing, `/health` hangs too, and anything that polls it piles up. Standards: outbound calls have timeouts `[now]`. → Hint: derive a child context with a deadline from the request context, with the duration as a named constant. Then add a test case for a pinger that blocks until its context is cancelled.
3. `docker-compose.yml:8` `"5433:5432"` publishes Postgres on every network interface, with the password `postgres`. Your plan is to test from a phone over the LAN, so anyone on that Wi-Fi can reach the database. → Hint: a published port can name the host address it binds to. Pick the loopback address.
4. `apps/web/src/App.tsx:8-19` fetching with `useEffect` + `useState` is the pattern `docs/standards.md` says to avoid (`[now]`: server data goes through one fetching layer, and the PRD picks TanStack Query). It also has no cleanup, so a slow response can set state after the component is gone. → Fine to keep for this one SETUP page if you decide so, but write the decision down in the build log. Slice 2 must start on TanStack Query, or you will copy this pattern everywhere.
5. `apps/web/src/App.test.tsx` only covers the success path. The "not healthy" branch (non-OK response and rejected fetch) is never run, and the issue asks for edge cases. The test is also still named "shows the welcome text", and the stubbed fetch is never restored. → Hint: add a second case where the fake fetch returns `ok: false`, rename the test after the behaviour it proves, and look up how Vitest undoes `vi.stubGlobal`.
6. Leftover from the Vite template: `apps/web/src/App.css` (`.counter`, `.hero`, ... nothing uses them), `src/assets/hero.png`, `react.svg`, `vite.svg`. That is dead code, and the CSS has hard-coded colours instead of tokens. → Delete what nothing imports. Check `index.css` too; Tailwind from `tokens.css` is a later slice.
7. Housekeeping before teach-back: the web page, test and proxy are still uncommitted (the Done-when browser check can only pass from a commit you can point to), and `ralph/review.sh` is changed too. → Commit them separately (`feat(web)` for the page and proxy, `chore(ralph)` for the script), each with `Refs: issue-01` where it applies. The build log says the proxy points to `8090`, but `vite.config.ts` and `.env.example` use `8080`: fix the log. The goose decision line (`✍️`) is still empty, and the Review section was empty until now.

### Nice to have
1. `apps/api/internal/config/config.go:15,20` `_, _ := os.LookupEnv(...)` ignores the second value on purpose, so `os.Getenv` says the same thing more simply. The PORT messages are inconsistent: `"something went wrong, no PORT"` does not say what to do, unlike `"DATABASE_URL is required"`. Your build log already lists the constants for env names and 65535.
2. `apps/api/main.go:27` `http.ListenAndServe` has no server timeouts (for example a header read timeout), and `/health` answers any HTTP method. Graceful shutdown is `[later]`; timeouts are cheap to add when you build the real server in slice 2. A table-driven test for the method is optional.
3. `apps/web/vite.config.ts:13-17` indentation is mixed, and the proxy target repeats the API port. Fine for now. `App.test.tsx` has no newline at the end of the file and mixes quote styles.
4. The migration is goose's placeholder (`SELECT 'up SQL query'`). The issue allows an empty migration, so it is OK; a comment saying why it is empty would help the next reader.

### What's good
- `HealthHandler` takes a small `Pinger` interface defined next to the handler, so `*pgxpool.Pool` fits without an adapter, and the test uses a fake instead of a real DB. That is exactly the "consumer owns the interface" rule.
- `config.Load` returns an empty `Config{}` on error, names the variable in each message, wraps the parse error with `%w` and quotes the typed value with `%q`. It never prints `DATABASE_URL`, so no password reaches the logs. The table-driven tests cover missing, empty, not-a-number and out-of-range, plus a valid case, and the failure messages say what was wanted.
- Secrets handling is right: `.env` ignored, `.env.example` committed with throwaway values, and nothing secret-looking in `apps/web`. Commit messages follow Conventional Commits with a "why" body and `Refs: issue-01`.
