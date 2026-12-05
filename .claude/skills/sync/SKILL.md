---
name: sync
description: Bring the Obsidian vault up to date with the Snapkas repo (Status.md, the current build log, reviews, decisions). Use when Tania says "sync", after she commits, at the end of a session, and automatically at the start of `next`.
---

Vault folder and rules: "Obsidian sync" in `CLAUDE.md`. Writing notes is not app code, so it's always allowed.

1. **Gather**: `git log --oneline -20`, `git status`, the issue files in `issues/`, any new `docs/reviews/issue-NN.md`, and the vault `Status.md` + `Build Log/`.
2. **Find what's stale**: commits whose `Refs: issue-NN` hash isn't in that issue's build log yet; issues whose status in `Status.md` doesn't match reality (started / review done / teach-back passed / committed); a review file not yet copied into the build log; a PRD in `issues/` that differs from the vault `00 PRD.md`.
3. **Update** only the 🤖 parts and the tables:
   - `Status.md`: issue rows (status emoji: ⬜ not started · 🟡 in progress · 🔍 review · 🎓 teach-back · ✅ done), "Urutan berikutnya", `updated:` date.
   - `Build Log/NN - <issue>.md`: create it from `_template.md` if missing; fill "Apa yang saya bangun" (what changed, commit hashes, hint count if known) and "Review" (verdict + Must-fix list + what she fixed).
   - `Yang saya pelajari ✍️` / `Bug yang menggigit ✍️`: only from what actually happened in **this** conversation. If you don't know, leave it and remind her to write it.
4. **Never** touch the other ✍️ parts (time, content material). Never invent learnings, bugs or passes.
5. Reply with a 3–6 line list of what changed in which note, and anything she still needs to fill in herself.

If nothing is stale, say "Vault is up to date" and stop.
