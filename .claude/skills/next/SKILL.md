---
name: next
description: Start or resume a Snapkas work session. Reads the status, the current issue and git, then tells Tania where she is and the next smallest step. Use at the start of every session or when she asks "where was I" / "what's next".
---

0. Run the `sync` skill first (quietly; mention only what it changed), so commits made outside Claude land in the vault.
1. Read `CLAUDE.md`, the vault `Status.md` (path in "Obsidian sync"), `git log --oneline -10` and `git status`.
2. Find the current issue: the first row in `Status.md` that isn't ✅, then its file in `issues/`. If there's no PRD yet, the next step is `grill-me`; if there's a PRD but no issues, it's `prd-to-issues`.
3. Compare the issue's "Done when" list with the code and tests to see what's already done. Look, don't edit.
4. Reply in this shape (short):
   ```
   📍 Issue NN: <title> (<tag>)
   ✅ Done: …
   ⏭️ Next step: <one small task, as a goal, e.g. "make the file input show a preview of the picked photo"> (~<minutes>)
   🧠 Concept you'll need: <one line + a doc link>
   ⚠️ Watch out: <one likely pitfall>
   ```
5. Ask: "Ready? Tell me when you're stuck or when it works." Then switch to the `tutor` skill.

Never write the code for the next step. If the session is getting long (lots of context), suggest she finish the step, update the build log, and start a fresh session with `next`.
