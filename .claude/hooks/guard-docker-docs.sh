#!/usr/bin/env bash
# PreToolUse dla subagenta docker-docs: bez zapisu do plików (filename), a browser_navigate
# tylko na https://docs.docker.com/. Exit 2 blokuje wywołanie. Brak jq albo zły JSON też blokuje.
input=$(cat)
deny() {
  echo "docker-docs: $1" >&2
  exit 2
}

tool=$(jq -er '.tool_name' <<<"$input" 2>/dev/null) || deny "nie można odczytać wywołania"

jq -e '.tool_input | has("filename") | not' <<<"$input" >/dev/null 2>&1 ||
  deny "parametr filename zapisuje plik, a agent działa tylko w trybie odczytu"

[[ $tool == mcp__playwright__browser_navigate ]] || exit 0

case "$(jq -r '.tool_input.url // empty' <<<"$input")" in
  https://docs.docker.com | https://docs.docker.com/*) exit 0 ;;
esac

deny "dozwolona jest tylko oficjalna dokumentacja https://docs.docker.com/"
