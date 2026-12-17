#!/usr/bin/env bash
# preToolUse: blokuje niebezpieczne wywołania (odpowiednik `deny` z .claude/settings.json).
#  - `pip install` / `uv pip install` (pakiety dodajemy przez `uv add`)
#  - odczyt pliku .env przez powłokę (cat/less/head/tail/grep/sed/awk/bat/source)
# Deny = exit 2 + JSON {"permissionDecision":"deny",...} na stdout, powód na stderr.
#
# Celowo bez jq i bez zależności od nazw pól payloadu (nazwy argumentów narzędzi nie są
# udokumentowane): dopasowuje surowy tekst wywołania. Daje fałszywe alarmy, gdy takie
# słowa są w treści heredoca. Nazwa narzędzia służy tylko do zawężenia reguł do powłoki.

input=$(cat)

tool=$(grep -oE '"(toolName|tool_name)"[[:space:]]*:[[:space:]]*"[^"]*"' <<<"$input" | head -n1 | sed -E 's/.*:[[:space:]]*"([^"]*)"/\1/')

deny() {
  echo "Zablokowano: $1" >&2
  printf '{"permissionDecision":"deny","permissionDecisionReason":"%s"}\n' "$1"
  exit 2
}

is_shell=0
if [[ -z "$tool" ]] || grep -Eiq 'bash|powershell|shell|terminal|exec|command' <<<"$tool"; then
  is_shell=1
fi

# Granica słowa dla komend: znak niebędący częścią nazwy albo koniec tekstu.
end='([^[:alnum:]_-]|$)'

if ((is_shell)); then
  if grep -Eq "(pip3?|uv[[:space:]]+pip)[[:space:]]+install${end}" <<<"$input"; then
    deny "pakiety dodawaj przez 'uv add' (albo 'uv add --dev'), żeby pyproject.toml i uv.lock zostały spójne."
  fi

  if grep -Eq '(cat|less|more|head|tail|grep|sed|awk|bat|source)[[:space:]][^;&|]*\.env([^[:alnum:]_.-]|$)' <<<"$input"; then
    deny "plik .env może zawierać sekrety. Nie czytaj go. Dostępne ustawienia opisuje config.py (prefiks SHORT_URL_)."
  fi
fi

exit 0
