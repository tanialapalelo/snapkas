#!/usr/bin/env bash
# Snapkas rule: Tania writes every line of app code.
# Blocks Claude's Edit/Write/NotebookEdit on anything under apps/.
# To turn it off for a moment, remove the hook from .claude/settings.json.
set -euo pipefail

path=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
[[ -z "$path" ]] && exit 0

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
case "$path" in
  "$root"/apps/*|apps/*|./apps/*)
    echo "Blocked: Tania writes all Snapkas app code herself (CLAUDE.md, 'The one rule')." >&2
    echo "Don't edit $path. Use the tutor skill: ask a question or give the next hint instead." >&2
    exit 2
    ;;
esac
exit 0
