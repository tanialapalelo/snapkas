# Run `make check` before every commit: it is what CI runs.
# `migrate` and repository tests need Postgres (`make db`).
.PHONY: check go-check web-check db migrate

# The local compose database. CI sets its own.
DATABASE_URL ?= postgres://postgres:postgres@localhost:5433/snapkas?sslmode=disable
export DATABASE_URL

GOOSE = go run github.com/pressly/goose/v3/cmd/goose@v3.30.2

check: go-check web-check

go-check:
	cd apps/api && golangci-lint run ./... && go vet ./... && go test -race ./...

web-check:
	cd apps/web && pnpm install --frozen-lockfile && pnpm lint && pnpm build && pnpm test

db:
	docker compose up -d

migrate:
	cd apps/api && $(GOOSE) -dir migrations postgres "$(DATABASE_URL)" up
