# Run `make check` before every commit: it is what CI runs.
# `migrate` and repository tests need Postgres (`make db`).
.PHONY: check go-check web-check db ready migrate dev dev-run backup restore password demo e2e samples read-check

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

ready: db
	@until docker exec snapkas_db pg_isready -q; do sleep 1; done

migrate:
	cd apps/api && $(GOOSE) -dir migrations postgres "$(DATABASE_URL)" up

# Runs the built API on port $(1) and the pages on port $(2) until Ctrl+C.
define serve
	@PORT=$(1) ./.dev/$(3) & api=$$!; trap 'kill $$api 2>/dev/null' EXIT; \
	sleep 1; kill -0 $$api || exit 1; \
	API_URL=http://127.0.0.1:$(1) pnpm --dir apps/web dev --port $(2) --strictPort --bypass-lock $(WEB_FLAGS)
endef

# Reads your .env file, when there is one.
SETTINGS = set -a; test ! -f .env || . ./.env; set +a

# The whole app on http://localhost:5173, stopped with Ctrl+C. It needs
# ALLOWED_EMAILS, from .env or the environment. Your entries are copied before
# anything else touches them. The API takes port 8090, not 8080, which
# other projects use: a proxy pointed at the wrong app sends it your password.
# For a phone on the same Wi-Fi: make dev WEB_FLAGS=--host
dev:
	@$(SETTINGS); $(MAKE) dev-run

dev-run: ready
	@test -n "$$ALLOWED_EMAILS" || { echo "Add a line ALLOWED_EMAILS=you@example.com to .env first, or nobody can sign up."; exit 1; }
	@./scripts/backup.sh --if-any
	$(MAKE) migrate
	cd apps/web && pnpm install --frozen-lockfile
	cd apps/api && go build -o ../../.dev/api .
	$(call serve,8090,5173,api)

# Copies your entries to a new file in BACKUP_DIR, ~/snapkas-backups by default.
# It holds your money and your login, so keep it private.
backup: ready
	@./scripts/backup.sh

# Puts a copy back: make restore FILE=~/snapkas-backups/snapkas-....dump. What
# was there until now is kept beside it.
FILE ?=
restore: ready
	@./scripts/backup.sh --restore "$(FILE)"

# Forgotten your password? Prints a new one, and logs out every device.
EMAIL ?=
password: ready
	@$(SETTINGS); cd apps/api && PORT=8090 go run . -reset-password "$(EMAIL)"

# The app with three invented months on http://localhost:5174. It has a database
# of its own, made new at every start, and the fake photo reader: it never
# touches your entries and never asks Claude. QUIET=6 leaves the last six days
# empty, as if you forgot.
DEMO_DATABASE_URL ?= postgres://postgres:postgres@localhost:5433/snapkas_demo?sslmode=disable
DEMO_RESET ?= $(MAKE) db && until docker exec snapkas_db pg_isready -q; do sleep 1; done && docker exec snapkas_db dropdb -U postgres --if-exists --force snapkas_demo && docker exec snapkas_db createdb -U postgres snapkas_demo
QUIET ?= 0

demo: export DATABASE_URL = $(DEMO_DATABASE_URL)
demo: export EXTRACTOR = fake
demo: export ALLOWED_EMAILS = demo@snapkas.local
demo:
	$(DEMO_RESET)
	cd apps/web && pnpm install --frozen-lockfile
	cd apps/api && go build -o ../../.dev/api-demo . && go run ./cmd/demo -quiet $(QUIET)
	$(call serve,8091,5174,api-demo)

# Browser tests against a throwaway database and the fake photo reader.
# First time: pnpm --dir apps/web exec playwright install chromium
E2E_DATABASE_URL ?= postgres://postgres:postgres@localhost:5433/snapkas_e2e?sslmode=disable
E2E_RESET ?= docker exec snapkas_db dropdb -U postgres --if-exists --force snapkas_e2e && docker exec snapkas_db createdb -U postgres snapkas_e2e

e2e:
	$(E2E_RESET)
	$(MAKE) migrate DATABASE_URL="$(E2E_DATABASE_URL)"
	cd apps/api && go build -o ../../.dev/api-e2e .
	cd apps/web && DATABASE_URL="$(E2E_DATABASE_URL)" pnpm e2e

# Sends the drawn samples through the real reader and prints what it read right
# and wrong. Every picture is one request on your Claude subscription, or on
# your key with EXTRACTOR=api. ONLY=gopay reads the pictures with that name.
ONLY ?=
read-check:
	cd apps/api && go run ./cmd/readcheck -only "$(ONLY)"

# Takes the pictures of the drawn samples again, after a change to their pages.
samples:
	cd apps/web && node scripts/draw-samples.mjs
