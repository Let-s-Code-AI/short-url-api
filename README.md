# short-url-api

Małe API do skracania linków (FastAPI + SQLite), zarządzane przez `uv`.

## Uruchomienie lokalne

```bash
uv sync
uv run uvicorn main:app --reload
```

## Testy i lint

```bash
uv run python check.py   # ruff check + ruff format --check + pytest (pokrycie >= 90%)
```

## Docker + monitoring (Loki, Alloy, Grafana)

```bash
docker compose up -d --build
```

API: http://127.0.0.1:8000, Grafana: http://127.0.0.1:3000. Ustawienia przez zmienne `SHORT_URL_*` (zob. `config.py`).
