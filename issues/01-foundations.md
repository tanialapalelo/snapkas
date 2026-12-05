# 01: Foundations

Tag: SETUP
Blocked by: none

## What
Set up everything the later slices stand on: Postgres in Docker, the Go API skeleton (`config`, `httpx`, a migration tool, a `/health` endpoint that really queries the DB), Vitest + Testing Library in `apps/web`, and the Vite proxy so the web app calls the API. The tutor may give exact commands; you run them and write the files.

## Concepts
- Docker Compose for a local Postgres, and a versioned migration tool (`goose` or `golang-migrate`, you choose and note why)
- Go `net/http` routing and failing fast on bad config
- Vite dev proxy (no CORS needed in dev)

## Done when
- [ ] `docker compose up -d` starts Postgres; `.env.example` is committed, `.env` is gitignored
- [ ] `config.Load()` returns an error when a required env var is missing or invalid
- [ ] `GET /health` returns 200 only when the DB answers a ping
- [ ] A first (empty or `users`-less) migration runs up and down
- [ ] Browser check: the web page shows the `/health` result fetched through the Vite proxy
- [ ] `pnpm --dir apps/web lint && build && test` and `cd apps/api && go vet ./... && go test ./...` all pass
- [ ] Build log `01 - foundations.md` written, Status.md updated

## Tests to write first
- `config_test`: `Load` returns an error naming the variable when `DATABASE_URL` is empty (table-driven: missing, empty, invalid port)
- `config_test`: `Load` returns a filled `Config` when all variables are valid
- `health_handler_test`: returns 200 when the DB pinger succeeds, 503 when it fails (fake pinger, no real DB)
- Web: one smoke test that renders `App` and finds the health text (proves Vitest + Testing Library work)

## Content capture
`docker compose up`, then the browser flipping from "loading" to "API: ok" for the first time.
