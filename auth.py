"""Konta, hasła (scrypt) i sesje po stronie serwera."""

import hashlib
import hmac
import secrets
import sqlite3
import time

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field

from config import Settings, get_settings
from db import get_db

SESSION_COOKIE = "session"
# koszt wg OWASP dla scrypt: N=2^14, r=8, p=5 (16 MiB pamięci na próbę)
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**14, 8, 5

router = APIRouter(prefix="/auth")


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class UserOut(BaseModel):
    id: int
    email: str


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode("utf-8", "surrogatepass"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P
    )


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


# porównywany, gdy e-maila nie ma w bazie, żeby czas odpowiedzi nie zdradzał, czy konto istnieje
DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def get_current_user(
    session: str | None = Cookie(default=None),
    db: sqlite3.Connection = Depends(get_db),
) -> UserOut:
    row = None
    if session:
        row = db.execute(
            "SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id "
            "WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
            (hash_token(session), int(time.time())),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=401, detail="Wymagane logowanie")
    return UserOut(**dict(row))


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: RegisterIn, db: sqlite3.Connection = Depends(get_db)) -> UserOut:
    email = payload.email.lower()
    try:
        cursor = db.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (email, hash_password(payload.password)),
        )
        db.commit()
    except sqlite3.IntegrityError as exc:
        raise HTTPException(status_code=409, detail="Ten e-mail jest już zajęty") from exc
    return UserOut(id=cursor.lastrowid, email=email)


def _reserve_attempt(db: sqlite3.Connection, email: str, ip: str, settings: Settings) -> None:
    """Zapisuje próbę przed sprawdzeniem hasła, więc równoległe żądania nie obejdą limitu."""
    now = int(time.time())
    db.execute(
        "DELETE FROM login_attempts WHERE attempted_at <= ?", (now - settings.login_window_seconds,)
    )
    # warunek i wstawienie w jednym poleceniu, czyli atomowo
    cursor = db.execute(
        "INSERT INTO login_attempts (email, ip, attempted_at) SELECT ?, ?, ? "
        "WHERE (SELECT COUNT(*) FROM login_attempts WHERE email = ? AND ip = ?) < ?",
        (email, ip, now, email, ip, settings.login_max_attempts),
    )
    db.commit()
    if cursor.rowcount == 0:
        raise HTTPException(status_code=429, detail="Zbyt wiele prób logowania. Spróbuj później.")


@router.post("/login", response_model=UserOut)
def login(
    payload: LoginIn,
    request: Request,
    response: Response,
    session: str | None = Cookie(default=None),
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserOut:
    email = payload.email.lower()
    ip = request.client.host if request.client else ""
    _reserve_attempt(db, email, ip, settings)

    row = db.execute("SELECT id, password_hash FROM users WHERE email = ?", (email,)).fetchone()
    valid = verify_password(payload.password, row["password_hash"] if row else DUMMY_HASH)
    if row is None or not valid:
        raise HTTPException(status_code=401, detail="Błędny e-mail lub hasło")

    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM login_attempts WHERE email = ? AND ip = ?", (email, ip))
    db.execute(
        "DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?",
        (now, hash_token(session or "")),
    )
    db.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (hash_token(token), row["id"], now + settings.session_ttl_seconds),
    )
    db.commit()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )
    return UserOut(id=row["id"], email=email)


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    session: str | None = Cookie(default=None),
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    if session:
        db.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(session),))
        db.commit()
    response.delete_cookie(
        SESSION_COOKIE, httponly=True, secure=settings.cookie_secure, samesite="lax"
    )


@router.get("/me", response_model=UserOut)
def me(user: UserOut = Depends(get_current_user)) -> UserOut:
    return user
