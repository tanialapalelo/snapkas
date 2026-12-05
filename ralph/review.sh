#!/usr/bin/env bash
# Review one issue in a FRESH Claude session (never review from the session
# that helped write the code). The reviewer can read and run checks. It may
# only Write its report (docs/reviews/ + the vault build log); Edit is off and
# the guard hook blocks anything under apps/.
# usage: ralph/review.sh issues/01-core-loop.md
set -euo pipefail

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "usage: ralph/review.sh issues/NN-name.md" >&2
  exit 1
fi
issue="$1"
cd "$(git rev-parse --show-toplevel)"

# issues/01-core-loop.md -> issue-01
id="issue-$(basename "$issue" | cut -d- -f1)"

# Base = parent of the first commit that refs this issue. If none yet, HEAD
# (so only uncommitted work is reviewed).
first=$(git log --reverse --format=%H --grep="Refs: $id" 2>/dev/null | head -n 1 || true)
if [[ -n "$first" ]]; then
  base=$(git rev-parse "$first^" 2>/dev/null || git hash-object -t tree /dev/null)
else
  base=HEAD
fi

claude --disallowedTools="Edit,MultiEdit,NotebookEdit" --add-dir "$HOME/Documents/Obsidian Vault/LearningLoop/Notes/Technical/Personal Project/Snapkas - Money Tracker" \
  "Review this issue. Your instructions and standards are below.

Issue file: $issue ($id)
Base for the diff: $base   (run: git diff $base   and   git log --oneline $base..HEAD)

$(cat .claude/skills/review/SKILL.md)

## Issue
$(cat "$issue")

## CLAUDE.md
$(cat CLAUDE.md)"
