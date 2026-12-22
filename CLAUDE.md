# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# API skracacza linków (FastAPI + SQLite)

Małe API do skracania linków. Zależności zarządza `uv` (wersje są w `uv.lock`). Pracuj w korzeniu repo.

## Zasady

- Walidacja wejścia i wyjścia przez modele Pydantic. URL-e waliduj typem `HttpUrl`.
- SQL zawsze parametryzowany (`?`), nigdy sklejany z danych użytkownika. Wiersze jako `sqlite3.Row`.
- Połączenie z bazą dostajesz przez zależność `get_db` (jedno na żądanie, zamykane po nim). Nie otwieraj własnych połączeń w endpointach.
- Kody generuj przez `secrets` (nie `random`), małe litery i cyfry. Kolizje klucza: ponawiaj do `MAX_CODE_ATTEMPTS`, potem HTTP 503.
- Przekierowanie zwiększa `clicks` atomowo (`UPDATE ... RETURNING`). Nieznany kod to 404. Zachowaj `redirect_status` z ustawień.
- Hasła tylko jako hash `scrypt` z solą, token sesji z `secrets`, w bazie wyłącznie jego hash. Hasła i tokeny nie trafiają do logów ani odpowiedzi (także 422 z `/auth/*`).
- Endpointy chronione biorą `Depends(get_current_user)`, a zapytania o cudze zasoby filtrują po `owner_id` i zwracają 404.
- Ustawienia tylko przez `config.Settings` (prefiks `SHORT_URL_`, opcjonalnie `.env`). Nie czytaj `os.environ` w kodzie aplikacji.
- `get_settings()` jest cache'owane. Test zmieniający zmienne środowiskowe musi wyczyścić cache (`get_settings.cache_clear()`), tak jak fixture `db_path`.
- Nowy kod ma testy. Pokrycie gałęzi musi zostać na poziomie ≥ 90% (wymusza to pytest). Nie obniżaj progu, żeby coś „przeszło”.
- Ruff: linia do 100 znaków, reguły `E, F, I, UP, B, SIM`. Nie wyłączaj reguł przez `noqa`, dopóki da się poprawić kod.
- Zależności dodawaj przez `uv add` (`--dev` dla narzędzi), nie przez `pip install`. Nie edytuj `uv.lock` ręcznie.
- Nie czytaj pliku `.env` i nie wypisuj jego zawartości. Plików `*.db` nie commituj.
- Commity piszesz w konwencji Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`, opcjonalnie z zakresem, np. `feat(frontend):`). Nie podpisuj commitów (bez `Co-Authored-By` i stopek o Claude).

## Sposób pracy

1. Zmień kod i dopisz albo popraw test. Po każdej edycji `.py` hook uruchamia `ruff format` i `ruff check`.
2. `uv run python check.py` (albo `/api-review`, żeby dostać też recenzję zmian).
3. Pokaż użytkownikowi krótkie podsumowanie zmian i wynik kontroli.
4. Nie uruchamiaj serwera (`uvicorn`) w tle i nie zostawiaj go działającego. Do weryfikacji endpointów służy `TestClient` w testach.

Odpowiadaj po polsku, zwięźle.

## Plan wielocommitowy

Stosuj, gdy zadanie obejmuje więcej niż jedną logiczną zmianę (np. API i frontend, refaktor i nowa funkcja). Pojedyncza mała poprawka to jeden commit bez planu.

1. Przed edycją pokaż ponumerowaną listę commitów. Dla każdego podaj: komunikat (Conventional Commits), pliki i sposób weryfikacji.
2. Poczekaj na akceptację planu przez użytkownika.
3. Jeden commit to jedna logiczna zmiana razem z jej testami. Po każdym commicie repo ma działać.
4. Przed każdym commitem uruchom `uv run python check.py`, a dla zmian w `frontend/` także `npm test` i `npm run build`. Commituj dopiero, gdy przejdą.
5. Dodawaj do indeksu tylko pliki z bieżącego kroku (bez `git add -A` i `git add .`).
6. Jeśli plan trzeba zmienić (nowy, usunięty lub przestawiony commit), powiedz o tym i pokaż poprawioną listę.

## Komendy

```bash
uv sync                                          # instalacja zależności
uv run python check.py                           # ruff check + ruff format --check + pytest z pokryciem (to samo robi CI)
uv run ruff format . && uv run ruff check --fix .  # naprawa formatowania i prostych błędów
uv run pytest tests/test_main.py                 # jeden plik
uv run pytest tests/test_main.py::test_create_and_redirect   # jeden test
uv run uvicorn main:app --reload                 # lokalny serwer (/docs = Swagger)
cd frontend && npm test                          # testy frontendu (Vitest); `npm run build` robi typecheck + build
```

## Architektura

- Płaski układ, bez pakietu (`package = false`, `pythonpath = ["."]`): `main.py` (aplikacja i endpointy),
  `auth.py` (router `/auth/*`, hasła, sesje, zależność `get_current_user`), `config.py` (`Settings`, `get_settings`), `db.py` (`connect`, `init_db`, zależność `get_db`, `SCHEMA`), `check.py` (kontrole jakości).
- Konta: `POST /auth/register` (201, 409, 422), `POST /auth/login` (200, 401, 429, ustawia cookie `session`),
  `POST /auth/logout` (204), `GET /auth/me` (200, 401).
- Endpointy: `POST /links` (wymaga sesji; 201, zwraca `code` i `short_url` = `/r/{code}`), `GET /r/{code}` (przekierowanie, licznik),
  `GET /links/{code}/stats`, `DELETE /links/{code}` (oba tylko dla właściciela: bez sesji 401, cudzy lub nieznany kod 404; DELETE daje 204 bez treści), `GET /ready` (readiness probe: 200 albo 503, gdy baza nie działa).
  Middleware `log_duration` loguje czas każdego żądania (poza `/ready`); z `duration_ms=` korzysta dashboard Grafany.
- Tabele `users`, `sessions`, `login_attempts` i `links(code PK, url, clicks, created_at, owner_id)` powstają w `lifespan`
  przez `init_db`. Nie ma narzędzia do migracji: `owner_id` do starej bazy dodaje `ALTER TABLE` w `init_db`, a stare linki
  (`owner_id` = NULL) tylko przekierowują. Zmiana schematu wymaga świadomej decyzji, bo `CREATE TABLE IF NOT EXISTS`
  nie zmieni istniejącej bazy.
- Testy w `tests/`: `conftest.py` (fixtures `db_path`, `anon_client`, zalogowany `client` i drugi użytkownik `other_client`,
  na tymczasowej bazie, `base_url` https ze względu na cookie `Secure`), `test_main.py`, `test_auth.py`, `test_config.py`.
  `TestClient` musi działać w `with`, bo wtedy startuje `lifespan` i powstaje tabela.

- `frontend/`: osobna aplikacja Vite + TypeScript (bez frameworka, własny `package.json`). `src/api.ts` (klient API),
  `src/storage.ts` (historia w `localStorage`, osobna dla użytkownika, bo API nie ma listy linków), `src/main.ts` (DOM). Dev serwer proxy'uje
  `/auth`, `/links` i `/r` do API (`vite.config.ts`), więc nie ma CORS. Dane użytkownika wstawiaj przez `textContent`, nigdy `innerHTML`.
  Hooki, `check.py` i CI nie obejmują frontendu (sprawdzaj ręcznie `npm test` i `npm run build`).

## Docker

- `Dockerfile`: dwuetapowy build na `python:3.13-slim`. Etap `build` instaluje tylko zależności produkcyjne (`uv sync --locked --no-dev`, wg `uv.lock`), a obraz końcowy kopiuje `.venv` i `main.py`, `config.py`, `db.py`, `auth.py` (nowy moduł trzeba tu dopisać). Nie kopiuj tu `tests/`, `frontend/` ani `.env`.
- Proces działa jako nieuprzywilejowany użytkownik `app` (uid 10001). Baza jest pod `SHORT_URL_DB_PATH=/data/links.db`, katalog `/data` należy do `app`.
- `HEALTHCHECK` odpytuje `GET /ready` (200/503). Od tego zależy `depends_on: condition: service_healthy` w compose.
- `docker-compose.yml` (projekt `short-url`) uruchamia: `api` (port `127.0.0.1:8000`), `loki`, `alloy` (zbiera logi kontenerów), `grafana` (`127.0.0.1:3000`, dashboard z `duration_ms=`) i jednorazowy `smoke` (`monitoring/smoke.sh`: sprawdza API i wpis w Loki, kończy się kodem 0).
- Porty, długość kodu i kod przekierowania nadpisuje się zmiennymi w shellu lub w `.env` compose: `API_PORT`, `GRAFANA_PORT`, `SHORT_URL_CODE_LENGTH`, `SHORT_URL_REDIRECT_STATUS`, `SHORT_URL_COOKIE_SECURE` (w compose domyślnie `false`, bo dev działa po HTTP), `GRAFANA_ADMIN_PASSWORD`. Nie wpisuj w `.env` żadnych sekretów poza tymi.
- Uruchomienie: `docker compose up -d --build`. Stan i wynik smoke: `docker compose ps -a` oraz `docker compose logs smoke`. Zatrzymanie: `docker compose down` (dane w wolumenach zostają; `-v` je usuwa, pytaj przed tym).
- Stos Docker uruchamia użytkownik, nie agent. Nie uruchamiaj `docker compose up` bez zgody.
- Mount `/var/run/docker.sock` w `alloy` (tylko do odczytu) daje dostęp do API Dockera. To ustawienie dotyczy wyłącznie dev, nie kopiuj go do produkcji.
- Kontenery z innych projektów mogą zajmować te same porty (np. 8000). Przed `up` sprawdź `docker ps`, nie zatrzymuj cudzych kontenerów bez pytania.

## Automatyzacja w `.claude/`

- `settings.json`: allowlista komend `uv sync`, `uv run pytest|ruff|python check.py`. `uv add/remove/lock` i `uvicorn` wymagają zgody (`ask`).
  Zablokowane są `pip install`, `uv pip` i odczyt `.env`.
- Hooki: `guard-api.sh` (PreToolUse) blokuje `pip install`/`uv pip` oraz odczyt `.env` przez powłokę. Dopasowuje tekst
  całego polecenia, więc daje fałszywe alarmy, gdy takie słowa są w treści heredoca. `py-check.sh` (PostToolUse) robi
  `ruff format` + `ruff check` po edycji `.py` (wymaga `jq` i `uv`). `pytest-check.sh` (PostToolUse) po edycji `.py` w `tests/`
  uruchamia `uv run pytest <plik> --no-cov` (dla `conftest.py` całe `tests/`) i przy błędzie zwraca wynik przez `additionalContext`.
- `/api-review` uruchamia `check.py`, bierze `git diff` i przekazuje oba subagentowi `api-reviewer` (tylko odczyt).
- CI: `.github/workflows/ci.yaml` uruchamia `check.py` przy PR-ach i pushach do `main`.
- Skany Trivy: `.github/workflows/security.yaml` (PR, push do `main`, co tydzień) buduje i skanuje obraz API oraz repo
  (zależności, Dockerfile, sekrety). Blokują luki HIGH/CRITICAL z dostępną poprawką; pełny raport obrazu trafia do zakładki Security.
  Najpierw aktualizuj zależność lub obraz bazowy; wyjątek w `.trivyignore` tylko z komentarzem, dlaczego.
- Wersja dla Copilota jest w `.github/` (instrukcje, hooki, agent, skill). Przy zmianie zasad aktualizuj ją razem z tym plikiem
  i z `.claude/agents/api-reviewer.md`.
