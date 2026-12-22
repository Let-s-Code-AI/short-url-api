#!/usr/bin/env bash
# PostToolUse (Edit|Write): po zmianie pliku .py w tests/ uruchamia `uv run pytest <plik>`.
# Przy niepowodzeniu wynik idzie do agenta przez additionalContext (stdout, JSON).
# --no-cov: pyproject wymusza pokrycie 90% dla całego projektu, a pojedynczy plik go nie osiągnie.
# Kod 5 (brak testów w pliku, np. conftest.py) traktujemy jako brak problemu.
# Wymaga jq i uv; bez nich hook po prostu nic nie robi.

# uv instalowane przez instalator trafia do ~/.local/bin, którego sesja hooka może nie mieć w PATH
export PATH="$HOME/.local/bin:$PATH"

command -v jq >/dev/null 2>&1 || exit 0
command -v uv >/dev/null 2>&1 || exit 0

file=$(jq -r '.tool_input.file_path // empty')
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
root=$(pwd -P)

# ścieżka względem katalogu projektu; pliki spoza repo nie pasują do wzorca
rel=${file#"$root"/}
[[ "$rel" == tests/*.py && -f "$rel" ]] || exit 0

out=$(uv run --quiet pytest "$rel" --no-cov -q 2>&1)
rc=$?

if (( rc != 0 && rc != 5 )); then
  out=$(tail -n 80 <<<"$out")
  jq -n --arg msg "pytest ${rel} zakończył się błędem (kod ${rc}). Przeanalizuj wynik i napraw kod albo test:
${out}" \
    '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $msg}}'
fi

exit 0
