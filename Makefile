# Run `make check` before every commit: it is what CI runs.
# `migrate` and repository tests need Postgres (`make db`).
.PHONY: check go-check web-check db migrate dev e2e

# The local compose database. CI sets its own.
DATABASE_URL ?= postgres://postgres:postgres@localhost:5433/snapkas?sslmode=disable
export DATABASE_URL

# Colima ships Compose as its own command; Docker Desktop as a subcommand.
COMPOSE := $(shell docker compose version >/dev/null 2>&1 && echo docker compose || echo docker-compose)

GOOSE = go run github.com/pressly/goose/v3/cmd/goose@v3.30.2

check: go-check web-check

go-check:
	cd apps/api && golangci-lint run ./... && go vet ./... && go test -race ./...

web-check:
	cd apps/web && pnpm install --frozen-lockfile && pnpm lint && pnpm build && pnpm test

db:
	$(COMPOSE) up -d

migrate:
	cd apps/api && $(GOOSE) -dir migrations postgres "$(DATABASE_URL)" up

# The whole app on http://localhost:5173, stopped with Ctrl+C. It needs
# ALLOWED_EMAILS in the environment. The API takes port 8090, not 8080, which
# other projects use: a proxy pointed at the wrong app sends it your password.
# For a phone on the same Wi-Fi: make dev WEB_FLAGS=--host
dev: db
	@test -n "$$ALLOWED_EMAILS" || { echo "Set ALLOWED_EMAILS first, or nobody can sign up."; exit 1; }
	@until docker exec snapkas_db pg_isready -q; do sleep 1; done
	$(MAKE) migrate
	cd apps/web && pnpm install --frozen-lockfile
	cd apps/api && go build -o ../../.dev/api .
	@PORT=8090 ./.dev/api & api=$$!; trap 'kill $$api 2>/dev/null' EXIT; \
	sleep 1; kill -0 $$api || exit 1; \
	API_URL=http://127.0.0.1:8090 pnpm --dir apps/web dev --port 5173 --strictPort $(WEB_FLAGS)

# Browser tests against a throwaway database and the fake photo reader.
# First time: pnpm --dir apps/web exec playwright install chromium
E2E_DATABASE_URL ?= postgres://postgres:postgres@localhost:5433/snapkas_e2e?sslmode=disable
E2E_RESET ?= docker exec snapkas_db dropdb -U postgres --if-exists --force snapkas_e2e && docker exec snapkas_db createdb -U postgres snapkas_e2e

e2e:
	$(E2E_RESET)
	$(MAKE) migrate DATABASE_URL="$(E2E_DATABASE_URL)"
	cd apps/api && go build -o ../../.dev/api-e2e .
	cd apps/web && DATABASE_URL="$(E2E_DATABASE_URL)" pnpm e2e
