# Analiza projektu short-url-api

## Context
Zamówiona jest sama analiza pięciu obszarów (struktura, endpointy, baza, błędy, testy), bez zmian w kodzie.
Gałąź `feature/delete-links` nie ma jeszcze implementacji usuwania. Analiza oparta na lekturze plików;
testów i `check.py` nie udało się uruchomić (brak `uv` w środowisku).

## 1. Struktura
- Płaski backend: `main.py` (aplikacja, modele, endpointy, middleware), `db.py`, `config.py`, `check.py`.
- `tests/`: `conftest.py`, `test_main.py`, `test_config.py`.
- `frontend/`: Vite + TypeScript (`api.ts`, `storage.ts`, `main.ts`).
- Wdrożenie: `Dockerfile`, `docker-compose.yml`, `monitoring/` (Loki, Alloy, Grafana). CI: `.github/workflows/ci.yaml`.
- Automatyzacja: `.claude/` i odpowiednik dla Copilota w `.github/`.
- `Dockerfile` kopiuje tylko `main.py config.py db.py`, więc nowy moduł trzeba tam dopisać.

## 2. Endpointy (`main.py`)
| Endpoint | Sukces | Błędy |
|---|---|---|
| `POST /links` | 201, `code`, `short_url`, `url` | 422 zły URL, 503 po `MAX_CODE_ATTEMPTS` kolizjach |
| `GET /r/{code}` | `redirect_status` (domyślnie 307), `clicks + 1` | 404 |
| `GET /links/{code}/stats` | 200, `code`, `url`, `clicks` | 404 |
| `DELETE /links/{code}` | 204, bez treści | 404 |
| `GET /ready` | 200 | 503 |

Brak listy, edycji i uwierzytelniania. Usuwanie dodano po tej analizie (gałąź `feature/delete-links`).

## 3. Baza danych (`db.py`)
- SQLite przez `sqlite3`, bez ORM. Tabela `links(code PK, url, clicks, created_at)`.
- `init_db` w `lifespan`, brak migracji.
- `get_db`: jedno połączenie na żądanie, `sqlite3.Row`, `check_same_thread=False`, zamykane po żądaniu.
- SQL parametryzowany, `commit()` ręcznie w endpointach. Licznik atomowy (`UPDATE ... RETURNING`).

## 4. Obsługa błędów
- `HTTPException` (404, 503) z polskim `detail`; 422 z Pydantic.
- Kolizja kodu: `sqlite3.IntegrityError` i ponowne losowanie.
- Poza `/ready` błędy SQLite (np. `database is locked`) nie są obsługiwane i kończą się 500.
- Middleware `log_duration` loguje czas i status także przy nieobsłużonym wyjątku.
- Błędna konfiguracja zatrzymuje start (walidacja `Settings` w `lifespan`).
- Frontend: `ApiError` w `api.ts` mapuje 422, `detail`, błędy sieci i odpowiedzi bez JSON.

## 5. Testy
- `test_main.py`: tworzenie i przekierowanie, 404, 422, licznik, zapis w bazie, kolizje i 503, `/ready`, logowanie czasu.
- `test_config.py`: domyślne wartości, nadpisanie z env, błędny `code_length`.
- Fixtures: tymczasowa baza (`db_path`), `TestClient` w `with` (`client`).
- Próg pokrycia gałęzi 90%.
- Frontend: `api.test.ts` (klient API i historia); `main.ts` bez testów. CI i `check.py` frontendu nie obejmują.
- Nie znalazłem testów: niestandardowego `redirect_status`, błędnego `redirect_status`, błędów bazy poza `/ready`.

## Spostrzeżenia
- `CLAUDE.md` mówi, że dashboard Grafany korzysta z `duration_ms=`, ale dashboard w repo tego pola nie używa
  (panele czytają access log uvicorna). Albo opis jest nieaktualny, albo dashboard żyje poza repo.
- Ważne przed usuwaniem linków: API nie ma uwierzytelniania, a kody mają domyślnie 4 znaki (ok. 1,7 mln
  kombinacji). `DELETE` bez ochrony pozwoliłby każdemu, kto odgadnie kod, skasować cudzy link.
- Przy trwałym usunięciu kod może zostać wylosowany ponownie i stary skrót poprowadzi gdzie indziej.

## Weryfikacja
Stan testów nie jest potwierdzony. Po zainstalowaniu `uv`: `uv sync`, potem `uv run python check.py`.
