---
name: 'API Python'
description: 'Zasady pisania kodu i testów w API skracacza linków (FastAPI, SQLite, Pydantic, Ruff, pytest).'
applyTo: '**/*.py'
---

# Zasady dla kodu Python w API

- Walidacja wejścia i wyjścia przez modele Pydantic. URL-e waliduj typem `HttpUrl`. Endpointy mają `response_model`.
- SQL zawsze parametryzowany (`?`), nigdy sklejany z danych użytkownika. Wiersze jako `sqlite3.Row`.
- Połączenie z bazą dostajesz przez `Depends(get_db)` (jedno na żądanie, zamykane po nim). Nie otwieraj własnych połączeń w endpointach.
- Kody generuj przez `secrets` (nie `random`), małe litery i cyfry. Kolizje klucza ponawiaj do `MAX_CODE_ATTEMPTS`, potem HTTP 503.
- Przekierowanie zwiększa `clicks` atomowo (`UPDATE ... RETURNING`). Nieznany kod to 404. Zachowaj `redirect_status` z ustawień.
- Hasła tylko jako hash `scrypt` z solą, token sesji z `secrets`, w bazie wyłącznie jego hash. Hasła i tokeny nie trafiają do logów ani odpowiedzi (także 422 z `/auth/*`).
- Endpointy chronione biorą `Depends(get_current_user)`, a zapytania o cudze zasoby filtrują po `owner_id` i zwracają 404.
- Ustawienia tylko przez `config.Settings` (prefiks `SHORT_URL_`). Nie czytaj `os.environ` w kodzie aplikacji.
- `get_settings()` jest cache'owane. Test zmieniający zmienne środowiskowe musi wywołać `get_settings.cache_clear()` (patrz fixture `db_path`).
- `TestClient` używaj w `with`, bo wtedy startuje `lifespan` i powstaje tabela.
- Nowy kod ma testy. Pokrycie gałęzi musi zostać ≥ 90%. Nie obniżaj progu.
- Ruff: linia do 100 znaków, reguły `E, F, I, UP, B, SIM`. Po edycji hook uruchamia `ruff format` i `ruff check`, więc popraw błędy, które zgłosi.
- Zależności tylko przez `uv add`. Sekrety i ścieżki do baz nigdy w kodzie.
