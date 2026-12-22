---
name: commit-msg
description: Proponuje komunikat commita w konwencji Conventional Commits na podstawie zastage'owanych zmian. Nie wykonuje commita.
disable-model-invocation: true
allowed-tools: Bash(git diff *)
---

# Komunikat commita (Conventional Commits)

Przeanalizuj zmiany zastage'owane w indeksie i zaproponuj komunikat commita. **Nie wykonuj `git commit`** ani żadnej innej komendy modyfikującej repozytorium.

## Kroki

1. Uruchom `git diff --staged`, żeby zobaczyć zmiany w indeksie. Jeśli diff jest pusty, napisz, że nic nie jest zastage'owane, i zakończ.
2. Ustal typ zmiany: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`. Opcjonalnie dodaj zakres w nawiasie, np. `feat(frontend):`.
3. Napisz zwięzły opis w trybie rozkazującym, w jednej linii, do około 72 znaków.
4. Jeśli zmiana wymaga wyjaśnienia (np. dlaczego, skutki uboczne), dodaj krótki akapit treści po pustej linii.

## Format odpowiedzi

Pokaż użytkownikowi:
- proponowany komunikat w bloku kodu,
- jednym zdaniem, dlaczego wybrano dany typ.

## Zasady projektu

- Commity piszemy w Conventional Commits.
- **Bez** stopek `Co-Authored-By` i bez wzmianek o Claude (wg `CLAUDE.md`).
- Odpowiadaj po polsku, zwięźle.
