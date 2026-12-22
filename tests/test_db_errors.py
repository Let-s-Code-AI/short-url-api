import pytest

from config import get_settings


@pytest.fixture
def unopenable_db(client, tmp_path, monkeypatch):
    """Po starcie aplikacji ścieżka bazy wskazuje na katalog, którego nie ma."""
    monkeypatch.setenv("SHORT_URL_DB_PATH", str(tmp_path / "brak" / "links.db"))
    get_settings.cache_clear()
    return client


@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("get", "/ready", {}),
        ("post", "/links", {"json": {"url": "https://example.com"}}),
        ("get", "/r/aaaa", {}),
        ("get", "/links/aaaa/stats", {}),
        ("delete", "/links/aaaa", {}),
    ],
)
def test_endpoints_return_503_when_db_cannot_be_opened(unopenable_db, method, path, kwargs):
    r = getattr(unopenable_db, method)(path, **kwargs)
    assert r.status_code == 503
    assert r.json() == {"detail": "Baza niedostępna"}
