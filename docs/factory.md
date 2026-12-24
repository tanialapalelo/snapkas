# The software factory

Same design as in `dearfold`. A maintainer starts every ticket and merges every pull request. Agents never merge, deploy or push.

`ready-for-agent` label → Developer agent → checks and opens a PR → CI → QA agent + Reviewer agent → at most 2 fix rounds → `needs-human`, or you merge.

## One-time setup (maintainer)
1. A GitHub App installed on this repo only, permissions Contents, Pull requests and Issues: read & write. No Workflows permission, no webhook.
2. Actions variable `FACTORY_APP_CLIENT_ID`; Actions secrets `FACTORY_APP_PRIVATE_KEY` and `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`). Never paste these into a chat or a file in the repo.
3. Labels: `ready-for-agent`, `hard`, `ready-for-human`, `agent-pr`, `fix-round-1`, `fix-round-2`, `needs-human`.
4. Protect `main`: changes only through pull requests with the CI checks green.
