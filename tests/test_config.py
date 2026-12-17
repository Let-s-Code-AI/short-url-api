import pytest
from pydantic import ValidationError

from config import Settings


def test_defaults(monkeypatch):
    monkeypatch.delenv("SHORT_URL_CODE_LENGTH", raising=False)
    s = Settings(_env_file=None)
    assert s.code_length == 4
    assert s.redirect_status == 307


def test_env_override(monkeypatch):
    monkeypatch.setenv("SHORT_URL_CODE_LENGTH", "8")
    assert Settings(_env_file=None).code_length == 8


@pytest.mark.parametrize("value", ["1", "100", "abc"])
def test_invalid_code_length(monkeypatch, value):
    monkeypatch.setenv("SHORT_URL_CODE_LENGTH", value)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_custom_code_length_is_used(client, monkeypatch):
    from config import get_settings

    monkeypatch.setenv("SHORT_URL_CODE_LENGTH", "10")
    get_settings.cache_clear()
    code = client.post("/links", json={"url": "https://example.com"}).json()["code"]
    assert len(code) == 10
