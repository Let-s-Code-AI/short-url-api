import logging
import sqlite3
from contextlib import closing

import pytest
from conftest import PASSWORD

from config import get_settings
from db import init_db

CREDENTIALS = {"email": "a@example.com", "password": PASSWORD}


def query(db_path, sql, params=()):
    with closing(sqlite3.connect(db_path)) as conn:
        rows = conn.execute(sql, params).fetchall()
        conn.commit()
        return rows


def create(client):
    return client.post("/links", json={"url": "https://example.com/"}).json()["code"]


def test_register_login_me_logout(anon_client):
    r = anon_client.post("/auth/register", json=CREDENTIALS)
    assert r.status_code == 201
    assert set(r.json()) == {"id", "email"}

    r = anon_client.post("/auth/login", json=CREDENTIALS)
    assert r.status_code == 200
    cookie = r.headers["set-cookie"].lower()
    for flag in ("httponly", "samesite=lax", "secure", "max-age=604800"):
        assert flag in cookie
    assert anon_client.get("/auth/me").json()["email"] == "a@example.com"

    token = anon_client.cookies["session"]
    assert anon_client.post("/auth/logout").status_code == 204
    assert "session" not in anon_client.cookies
    anon_client.cookies.set("session", token)  # stare ciasteczko po wylogowaniu
    assert anon_client.get("/auth/me").status_code == 401


def test_logout_without_session(anon_client):
    assert anon_client.post("/auth/logout").status_code == 204


def test_duplicate_email_ignores_case(client):
    r = client.post("/auth/register", json={"email": "A@Example.com", "password": PASSWORD})
    assert r.status_code == 409


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "nie-email", "password": "sekretne-haslo"},
        {"email": "a@example.com", "password": "krotkie"},
        {"password": "sekretne-haslo"},
    ],
)
def test_invalid_registration_does_not_echo_password(anon_client, payload):
    r = anon_client.post("/auth/register", json=payload)
    assert r.status_code == 422
    assert payload["password"] not in r.text


def test_wrong_password_and_unknown_email_look_the_same(client):
    wrong = client.post("/auth/login", json={**CREDENTIALS, "password": "zle-haslo-000"})
    unknown = client.post("/auth/login", json={**CREDENTIALS, "email": "x@example.com"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_login_is_rate_limited(client, db_path, monkeypatch):
    monkeypatch.setenv("SHORT_URL_LOGIN_MAX_ATTEMPTS", "3")
    get_settings.cache_clear()
    bad = {**CREDENTIALS, "password": "zle-haslo-000"}
    assert [client.post("/auth/login", json=bad).status_code for _ in range(4)] == [
        401,
        401,
        401,
        429,
    ]
    assert client.post("/auth/login", json=CREDENTIALS).status_code == 429

    query(db_path, "UPDATE login_attempts SET attempted_at = 0")  # minęło okno
    assert client.post("/auth/login", json=CREDENTIALS).status_code == 200


def test_successful_login_resets_the_limit(client, monkeypatch):
    monkeypatch.setenv("SHORT_URL_LOGIN_MAX_ATTEMPTS", "2")
    get_settings.cache_clear()
    bad = {**CREDENTIALS, "password": "zle-haslo-000"}
    for _ in range(3):
        assert client.post("/auth/login", json=bad).status_code == 401
        assert client.post("/auth/login", json=CREDENTIALS).status_code == 200


def test_relogin_invalidates_previous_session(client):
    old = client.cookies["session"]
    client.post("/auth/login", json=CREDENTIALS)
    client.cookies.clear()
    client.cookies.set("session", old)
    assert client.get("/auth/me").status_code == 401


def test_expired_session_is_rejected(client, db_path):
    code = create(client)
    query(db_path, "UPDATE sessions SET expires_at = 0")
    assert client.get("/auth/me").status_code == 401
    assert client.get(f"/links/{code}/stats").status_code == 401


def test_links_require_login(anon_client):
    assert anon_client.post("/links", json={"url": "https://example.com"}).status_code == 401
    assert anon_client.get("/links/nope/stats").status_code == 401
    assert anon_client.delete("/links/nope").status_code == 401


def test_other_user_cannot_see_or_delete_link(client, other_client, db_path):
    code = create(client)
    assert other_client.get(f"/links/{code}/stats").status_code == 404
    assert other_client.delete(f"/links/{code}").status_code == 404
    assert query(db_path, "SELECT COUNT(*) FROM links WHERE code = ?", (code,)) == [(1,)]
    assert client.get(f"/links/{code}/stats").status_code == 200


def test_redirect_stays_public(client):
    code = create(client)
    client.post("/auth/logout")
    assert client.get(f"/r/{code}", follow_redirects=False).status_code == 307
    client.post("/auth/login", json=CREDENTIALS)
    assert client.get(f"/links/{code}/stats").json()["clicks"] == 1


def test_no_plaintext_secrets_in_database_or_logs(anon_client, db_path, caplog):
    with caplog.at_level(logging.DEBUG):
        anon_client.post("/auth/register", json=CREDENTIALS)
        anon_client.post("/auth/login", json=CREDENTIALS)
    token = anon_client.cookies["session"]
    with closing(sqlite3.connect(db_path)) as conn:
        dump = "\n".join(conn.iterdump())
    for secret in (PASSWORD, token):
        assert secret not in dump
        assert secret not in caplog.text


def test_old_database_is_migrated(tmp_path):
    path = tmp_path / "old.db"
    query(
        path,
        "CREATE TABLE links (code TEXT PRIMARY KEY, url TEXT NOT NULL, "
        "clicks INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    )
    query(path, "INSERT INTO links (code, url) VALUES (?, ?)", ("old1", "https://example.com/"))
    init_db(path)
    init_db(path)  # drugi start niczego nie psuje
    assert query(path, "SELECT code, owner_id FROM links") == [("old1", None)]


def test_ownerless_link_redirects_but_cannot_be_managed(client, db_path):
    query(db_path, "INSERT INTO links (code, url) VALUES (?, ?)", ("old1", "https://example.com/"))
    assert client.get("/r/old1", follow_redirects=False).status_code == 307
    assert client.get("/links/old1/stats").status_code == 404
    assert client.delete("/links/old1").status_code == 404
