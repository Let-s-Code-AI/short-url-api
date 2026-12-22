---
name: commit-msg
description: Analizuje staged zmiany (git diff --staged) i proponuje wiadomość commita w konwencji Conventional Commits. Nie wykonuje commita.
disable-model-invocation: true
allowed-tools: Bash(git diff *)
---

## Staged zmiany (git diff --staged)

!`git diff --staged --stat ; git diff --staged -- . ':!uv.lock' | head -400`

## Instrukcje

1. Jeśli sekcja powyżej jest pusta, napisz, że nic nie jest staged, i zakończ. Nie wykonuj `git add` ani innych poleceń zmieniających repo.
2. Przeanalizuj tylko staged zmiany. Nie oceniaj plików niestaged.
3. Wybierz typ Conventional Commits: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`. Zakres (np. `feat(frontend):`) dodaj tylko wtedy, gdy zmiany dotyczą jednego obszaru (`frontend`, `api`, `docker`, `monitoring`, `ci`).
4. Pierwsza linia: `typ(zakres): opis` w trybie rozkazującym, bez kropki na końcu, najlepiej do 72 znaków. Opis pisz po polsku, bo tak jest w projekcie.
5. Jeśli zmiana wymaga wyjaśnienia (dlaczego, skutki), dodaj krótką treść po pustej linii. Wypunktuj tylko istotne zmiany.
6. Nie dodawaj `Co-Authored-By`, stopek o Claude ani podpisów. Tak stanowi CLAUDE.md.
7. Pokaż gotową wiadomość w bloku kodu. Nie uruchamiaj `git commit` ani `git push`.
8. Jeśli staged zmiany łączą niepowiązane rzeczy, zaproponuj podział na kilka commitów i napisz wiadomość dla każdego.
