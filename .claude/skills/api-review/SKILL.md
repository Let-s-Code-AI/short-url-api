---
name: api-review
description: Uruchamia kontrole jakości API (ruff, pytest z pokryciem) i oddaje je razem z git diff do recenzji subagentowi api-reviewer.
disable-model-invocation: false
allowed-tools: Bash(uv run python check.py) Bash(git diff *)
---

## Wynik `check.py`

!`uv run python check.py 2>&1 | tail -120`

## Zmiany (git diff względem HEAD)

!`git diff HEAD --stat -- . ; git diff HEAD -- . ':!uv.lock' | head -600`

## Instrukcje

1. Jeśli `check.py` zakończył się błędem, wyjaśnij przyczynę i zaproponuj poprawkę. Niczego nie commituj.
2. Przekaż powyższy wynik i diff subagentowi `api-reviewer` (narzędzie Agent) i pokaż jego werdykt bez skracania.
   Jeśli diff jest pusty, a pliki są nowe i nieśledzone, poproś subagenta o przejrzenie wskazanych plików.
3. Zakończ jednym zdaniem: gotowe do commita albo wymaga poprawek (jakich). Nie uruchamiaj `git commit` ani `git push`. Decyzję podejmuje użytkownik.
