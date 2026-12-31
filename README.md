# Snapkas

Snap a receipt or a payment screenshot, check what Claude read, confirm, done.

## Run it on your laptop

You need Docker (Colima or Docker Desktop) running, Go, pnpm, and the `claude` CLI signed in.

Once: add a line `ALLOWED_EMAILS=you@example.com` to your `.env` file. Only those emails can sign up.

Every time, from this folder:

```sh
set -a && source .env && set +a && make dev
```

Open <http://localhost:5173> and sign up (the first time) or log in. Stop it with `Ctrl+C`.

To try it without using your Claude subscription, put `EXTRACTOR=fake` in front of `make dev`: every photo then reads as the same made-up receipt.

## Checks

| Command | What it does |
|---|---|
| `make db && make check` | Lint, unit and API tests. Run before every commit. |
| `make e2e` | Browser tests on a throwaway database with the fake photo reader. |

The first `make e2e` needs a browser: `pnpm --dir apps/web exec playwright install chromium`.

## Using it from a phone

Sign up on the laptop first. Then run the command above with `WEB_FLAGS=--host` added after `make dev`, and open the "Network" address it prints on your phone. It is plain HTTP, so anyone on that network could read your password: do this only at home.

## Putting it online

`docs/deploy.md`: one container plus Postgres, with an API key instead of the `claude` CLI.

## Docs

Spec: `issues/prd-v1.md` · Quality bar: `docs/standards.md` · Factory: `docs/factory.md`
