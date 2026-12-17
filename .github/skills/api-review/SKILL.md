---
name: api-review
description: Uruchamia kontrole jakości API (ruff, pytest z pokryciem) i oddaje je razem z git diff do recenzji subagentowi api-reviewer.
disable-model-invocation: true
---

## Instrukcje

1. Uruchom w terminalu, w korzeniu repo: `uv run python check.py 2>&1 | tail -120`.
   Potem: `git diff HEAD --stat -- . ; git diff HEAD -- . ':!uv.lock' | head -600`.
   Nie uruchamiaj innych komend poza tymi dwiema.
2. Jeśli `check.py` zakończył się błędem, wyjaśnij przyczynę i zaproponuj poprawkę. Niczego nie commituj.
3. Przekaż wynik `check.py` i diff subagentowi `api-reviewer` (użyj go jako subagenta) i pokaż jego werdykt bez skracania.
   Jeśli subagent jest niedostępny, zrób recenzję sam według tej samej listy: poprawność, bezpieczeństwo, konwencje, testy, zależności.
   Jeśli diff jest pusty, a pliki są nowe i nieśledzone, przejrzyj wskazane pliki.
4. Zakończ jednym zdaniem: gotowe do commita albo wymaga poprawek (jakich). Nie uruchamiaj `git commit` ani `git push`. Decyzję podejmuje użytkownik.
