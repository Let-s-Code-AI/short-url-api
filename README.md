# short-url-api

Małe API do skracania linków (FastAPI + SQLite), zarządzane przez `uv`.

## Uruchomienie lokalne

```bash
uv sync
uv run uvicorn main:app --reload
```

## Konta i sesje

Skracanie, statystyki i usuwanie linków wymagają konta (`/auth/register`, `/auth/login`), a linkiem zarządza
tylko właściciel. Przekierowanie `/r/{code}` jest publiczne. Sesja jest w cookie `HttpOnly`.

Cookie ma domyślnie flagę `Secure`. Przy pracy po lokalnym HTTP ustaw `SHORT_URL_COOKIE_SECURE=false`, jeśli
przeglądarka albo klient (np. Safari, skrypty) go nie odsyła. `docker compose` robi to domyślnie.
Inne ustawienia: `SHORT_URL_SESSION_TTL_SECONDS`, `SHORT_URL_LOGIN_MAX_ATTEMPTS`, `SHORT_URL_LOGIN_WINDOW_SECONDS`.

Linki utworzone przed wprowadzeniem kont nadal przekierowują, ale nie da się nimi zarządzać przez API.

## Frontend (Vite)

Prosty interfejs w `frontend/` (TypeScript, bez frameworka): skracanie linków, kopiowanie, ostatnie linki
(zapisywane w `localStorage`) i statystyki kliknięć. Dev serwer przekazuje `/auth`, `/links` i `/r` do API
(domyślnie `http://127.0.0.1:8000`, zmienisz to przez `API_PROXY_TARGET`), więc CORS nie jest potrzebny.

```bash
uv run uvicorn main:app --reload      # w jednym terminalu
cd frontend && npm install && npm run dev   # w drugim: http://localhost:5173
npm test                              # testy (Vitest)
npm run build                         # typecheck + build do frontend/dist
```

Zbudowany `frontend/dist` to statyczne pliki. Na produkcji serwuj je razem z API pod jednym originem
(reverse proxy przekazujący `/auth`, `/links` i `/r` do API), bo frontend używa ścieżek względnych.

## Testy i lint

```bash
uv run python check.py   # ruff check + ruff format --check + pytest (pokrycie >= 90%)
```

## Skany bezpieczeństwa (Trivy)

Workflow `security.yaml` skanuje obraz API i repo przy PR-ach, pushach do `main` i raz w tygodniu.
Blokuje przy lukach HIGH/CRITICAL, dla których jest poprawka. Lokalnie (wymaga `trivy`):

```bash
docker build --pull -t short-url-api:scan .
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 short-url-api:scan
trivy fs --scanners vuln,misconfig,secret --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 .
```

## Docker + monitoring (Loki, Alloy, Grafana)

```bash
docker compose up -d --build
```

API: http://127.0.0.1:8000, Grafana: http://127.0.0.1:3000. Ustawienia przez zmienne `SHORT_URL_*` (zob. `config.py`).
