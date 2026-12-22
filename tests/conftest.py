import pytest
from fastapi.testclient import TestClient

from config import get_settings
from main import app

PASSWORD = "tajne-haslo-123"


@pytest.fixture
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("SHORT_URL_DB_PATH", str(path))
    monkeypatch.setenv("SHORT_URL_COOKIE_SECURE", "true")
    get_settings.cache_clear()
    yield path
    get_settings.cache_clear()


@pytest.fixture
def anon_client(db_path):
    # https, bo inaczej klient nie odeśle ciasteczka Secure
    with TestClient(app, base_url="https://testserver") as c:  # with => uruchamia lifespan
        yield c


def sign_in(client, email):
    credentials = {"email": email, "password": PASSWORD}
    assert client.post("/auth/register", json=credentials).status_code == 201
    assert client.post("/auth/login", json=credentials).status_code == 200
    return client


@pytest.fixture
def client(anon_client):
    """Klient zalogowany jako a@example.com."""
    return sign_in(anon_client, "a@example.com")


@pytest.fixture
def other_client(client):
    """Drugi użytkownik na tej samej bazie, z własnym słoikiem na ciasteczka."""
    return sign_in(TestClient(app, base_url="https://testserver"), "b@example.com")
