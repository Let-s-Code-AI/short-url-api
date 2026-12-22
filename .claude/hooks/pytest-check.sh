#!/usr/bin/env bash
# PostToolUse (Edit|Write): po zmianie pliku .py w tests/ uruchamia `uv run pytest <plik>`.
# Gdy testy nie przechodzą, zwraca JSON z additionalContext, żeby agent sam naprawił błąd.
# --no-cov: próg pokrycia (90%) dotyczy całego zestawu, więc pojedynczy plik oblewałby go
# mimo zielonych testów. Progu pilnuje check.py.
# Wymaga jq i uv; bez nich hook po prostu nic nie robi.

command -v jq >/dev/null 2>&1 || exit 0
command -v uv >/dev/null 2>&1 || exit 0

root="${CLAUDE_PROJECT_DIR:-$PWD}"
file=$(jq -r '.tool_input.file_path // empty')
[[ "$file" == "$root"/tests/*.py && -f "$file" ]] || exit 0

cd "$root" || exit 0

target="${file#"$root"/}"
# conftest.py nie ma własnych testów, ale jego fixtures wpływają na wszystkie.
[[ "${file##*/}" == conftest.py ]] && target="tests"

out=$(uv run --quiet pytest "$target" --no-cov -q 2>&1)
status=$?

# 5 = nie zebrano żadnych testów (np. plik pomocniczy), to nie jest błąd.
if ((status != 0 && status != 5)); then
  jq -n --arg msg "pytest ${target} nie przechodzi (kod ${status}) po edycji ${file##*/}. Przeanalizuj i napraw przyczynę:
$(tail -n 80 <<<"$out")" \
    '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $msg}}'
fi

exit 0
