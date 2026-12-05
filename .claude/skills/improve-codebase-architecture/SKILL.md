---
name: improve-codebase-architecture
description: Scan Snapkas for shallow modules worth deepening, untested areas and overengineering, then propose refactors. Use every ~3 issues and before calling v1 done. Proposes only; never refactors.
---

Goal: keep modules **deep** (small interface, lots of behaviour behind it, see *A Philosophy of Software Design*) and keep tests wrapped around those interfaces.

## Steps
1. Read `CLAUDE.md`, `issues/prd-v1.md` (modules), and the exported API of each module in `apps/web/src` and `apps/api`.
2. Run the tests with coverage if the setup supports it.
3. Look for:
   - **Shallow modules**: interface almost as big as the implementation, or just forwarding calls.
   - **Leaky interfaces**: components that know API or DB internals; money formatting scattered around instead of one place.
   - **Duplication** one deep function could own (e.g. rupiah parsing, date parsing, month totals).
   - **Untested behaviour**, especially AI-response parsing and report math.
   - **Standards drift**: `[now]` rules from `docs/standards.md` that the code has quietly broken (handler containing SQL, errors without context, N+1, fetching in effects).
   - **Overengineering**: abstractions, state libraries or config for things outside v1. Removing code counts as improvement.
4. Pick **at most 3 candidates**, ranked by value ÷ effort.

## Output
```
### <n>. <short title>
Where: <files>
Problem: <1–2 sentences>
Proposal: <the deeper interface or the new tests; signatures only, no implementation>
Effort: S / M
```
Also append the candidates (titles + one line each, dated) to a "Catatan arsitektur" section in the vault `Status.md`, so they survive even if she picks none.

Ask Tania which one (if any) to turn into an issue. After she picks, write `issues/NN-refactor-<name>.md` in the same shape as the other issues (tag `LEARN`). Don't change any code.
