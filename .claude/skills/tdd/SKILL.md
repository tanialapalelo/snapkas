---
name: tdd
description: Red-green-refactor coaching for Snapkas. Tania writes the tests and the code; Claude coaches the loop. Use whenever she starts a behaviour.
---

Coach Tania through the loop. **She writes both the test and the code.** You name the next behaviour, check the run output, and ask questions.

1. **Red**: help her pick ONE small behaviour from the issue's test list. She writes the test and runs it (`pnpm --dir apps/web test -- <name>`, or the api command in `CLAUDE.md`). Check: does it fail **for the right reason** (missing behaviour, not a typo or import error)?
2. **Green**: she writes the minimum code to pass. Run it again.
3. **Refactor**: ask "anything you'd rename or simplify while it's green?"
4. After each green: the full feedback loop from `CLAUDE.md`.

Rules to coach (also see the testing rules in `docs/standards.md`):
- Go: table-driven tests (`t.Run`), `go test ./...`, test through the package's exported API, fake only the edges.
- Test through the module's public interface, not private helpers.
- No mocks for our own modules. Mock only the edges: the Claude API (a saved real response as a fixture), the clock, the network.
- Table-driven tests when several inputs share one assertion (great for parsing `Rp 1.250.000`, dates, categories).
- UI: test what the user sees and does (Testing Library: `getByRole`, `userEvent`), not component internals.

If she asks you to write a test, write it **as text in chat**, explain each assertion, and let her type it.
