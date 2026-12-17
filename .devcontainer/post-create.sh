#!/usr/bin/env bash
# Uruchamiany raz po utworzeniu kontenera. Nie wypisuje zmiennych środowiskowych.
set -euo pipefail

cd "$(dirname "$0")/.."

# świeże wolumeny należą do roota
sudo chown -R "$(id -u):$(id -g)" "$HOME/.claude" .venv

# jq jest potrzebny hookom Claude Code
if ! command -v jq >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq jq
fi

# ta sama wersja uv co w Dockerfile
pipx install uv==0.12.17
uv sync --locked

echo "Claude Code: uruchom 'claude' w korzeniu repo (tam są ustawienia i hooki)."
