#!/usr/bin/env bash
# PreToolUse (Bash): blokuje instalowanie pakietów poza `uv add` i odczyt pliku .env przez powłokę.
# Exit 2 = blokada wywołania, a stderr wraca do Claude'a jako powód.
# Celowo bez jq: to hook bezpieczeństwa i nie powinien przestać działać po cichu.

input=$(cat)

# Granica słowa dla komend: znak niebędący częścią nazwy albo koniec tekstu.
end='([^[:alnum:]_-]|$)'

if grep -Eq "(pip3?|uv[[:space:]]+pip)[[:space:]]+install${end}" <<<"$input"; then
  echo "Zablokowano: pakiety dodawaj przez 'uv add' (albo 'uv add --dev'), żeby pyproject.toml i uv.lock zostały spójne." >&2
  exit 2
fi

if grep -Eq '(cat|less|more|head|tail|grep|sed|awk|bat|source)[[:space:]][^;&|]*\.env([^[:alnum:]_.-]|$)' <<<"$input"; then
  echo "Zablokowano: plik .env może zawierać sekrety. Nie czytaj go. Dostępne ustawienia opisuje config.py (prefiks SHORT_URL_)." >&2
  exit 2
fi

exit 0
