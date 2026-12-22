#!/usr/bin/env bash
# PreToolUse (Bash): blokuje `git push --force` (i `-f`). Exit 2 = blokada, stderr wraca do Claude'a.
# Wzorzec wymaga, żeby "git push" stało na początku polecenia albo po separatorze (; & |),
# dzięki temu echo/grep z tekstem "git push --force" nie jest blokowane.
input=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$input") || exit 0

if grep -Eq '(^|[;&|])[[:space:]]*git[[:space:]]+push([[:space:]]+[^;&|]*)?[[:space:]](--force|-f)([[:space:]]|$)' <<<"$cmd"; then
  echo "Zablokowano: git push --force nadpisuje historię zdalnej gałęzi. Użyj zwykłego git push albo --force-with-lease po uzgodnieniu." >&2
  exit 2
fi

exit 0
