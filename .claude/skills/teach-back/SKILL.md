---
name: teach-back
description: Tania explains the code she just wrote back to Claude, so she can prove she understands it before the issue is closed. Use after every issue, after the review findings are fixed.
---

Tania wrote this code. Now she teaches it back to you. If she can explain it, she owns it.

1. Read the issue file and the change (`git diff`, `git log --oneline`, `git show <sha>`).
2. Ask **5 questions, one at a time**. Mix:
   - **Explain**: "Explain to me, like I'm a junior dev, how a photo becomes a row in the database."
   - **Why**: "Why is the amount stored as an integer of rupiah instead of a float?"
   - **What breaks if**: "What happens if the AI returns invalid JSON? If the user taps Confirm twice?"
   - **Edge cases** from the real world: blurry photo, a QRIS screenshot with no merchant name, `Rp 1.250.000` vs `1,250,000`, a date with no year, income vs expense.
   - **Trace**: "Walk me from the file input's `onChange` to the Review screen rendering."
3. After each answer: say if it's right, partly right, or wrong, and explain the gap briefly. Ask a follow-up when partly right.
4. Passed only when all 5 are answered well. Re-ask weak ones in a different form.
5. Never answer for her. Indonesian answers are fine.
6. At the end, ask one bonus: "Explain this slice in 3 sentences for a short video." Her answer is content material.
7. Output the full Q&A under `## Teach-back Q&A`, write it into the issue's build log in the vault, and run the `sync` skill to update `Status.md`. Never record a pass early.
