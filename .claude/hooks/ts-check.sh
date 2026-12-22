#!/usr/bin/env bash
# PostToolUse (Edit|Write): po zmianie pliku TypeScript we frontend/src robi `npm run typecheck` (tsc --noEmit).
# Przy błędach zwraca JSON z additionalContext, żeby agent sam poprawił kod (jak py-check.sh).
# Wymaga jq i npm; bez nich hook po prostu nic nie robi.

command -v jq >/dev/null 2>&1 || exit 0
command -v npm >/dev/null 2>&1 || exit 0

file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  */frontend/src/*.ts | */frontend/src/*.tsx) ;;
  *) exit 0 ;;
esac
[[ -f "$file" ]] || exit 0

cd "${CLAUDE_PROJECT_DIR:-.}/frontend" || exit 0

if ! out=$(npm run --silent typecheck 2>&1); then
  jq -n --arg msg "tsc zgłasza błędy po edycji ${file##*/}. Popraw je:
${out}" \
    '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $msg}}'
fi

exit 0
