#!/usr/bin/env bash
# PreToolUse (Bash): blokuje wymuszone wypychanie (push --force / -f / --force-with-lease)
# i `git reset --hard`, bo mogą nadpisać historię albo niezapisane zmiany.
# Dopasowuje tylko samo polecenie: wycina wartość "command" z wejścia i fragmenty w cudzysłowach
# (treść echo, wiadomość commita), żeby tekst o force push nie wywoływał fałszywego alarmu.
# Exit 2 = blokada wywołania, a stderr wraca do Claude'a jako powód.
# Celowo bez jq, tak jak guard-api.sh.

input=$(cat)

cmd=$(grep -oE '"command"[[:space:]]*:[[:space:]]*"([^"\\]|\\.)*"' <<<"$input" | head -n1 |
  sed -E 's/^"command"[[:space:]]*:[[:space:]]*"//; s/"$//; s/\\"[^\\"]*\\"//g; s/"[^"]*"//g; s/\x27[^\x27]*\x27//g')

end='([^[:alnum:]_-]|$)'

if grep -Eq "git[[:space:]]+push[^;&|]*[[:space:]](--force|--force-with-lease|-f)${end}" <<<"$cmd"; then
  echo "Zablokowano: wymuszone wypychanie (push --force) może nadpisać cudzą historię. Jeśli to zamierzone, zrób to ręcznie." >&2
  exit 2
fi

if grep -Eq "git[[:space:]]+reset[[:space:]]+[^;&|]*--hard${end}" <<<"$cmd"; then
  echo "Zablokowano: 'git reset --hard' kasuje niezapisane zmiany. Jeśli to zamierzone, zrób to ręcznie." >&2
  exit 2
fi

exit 0
