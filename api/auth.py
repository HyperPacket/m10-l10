"""Auth primitives: API-key verifier, JWT verifier, and token issuer."""
import os
import time
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException, Security
from fastapi.security import APIKeyHeader, OAuth2PasswordBearer
from jose import JWTError, jwt

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)

# Dev fixture — pre-computed bcrypt hash of "admin".
# Production would load from a database; this is scoped to the stretch only.
_USERS: dict[str, bytes] = {
    "admin": b"$2b$12$u4euHQhMfrzc0.pxK2NHCuNIHFC.AGczjFp4Yl6H9ESJcw3uYbYmK",
}


def verify_api_key(api_key: Optional[str] = Security(api_key_header)) -> str:
    """Verify X-API-Key header; raises 401 if missing or invalid."""
    valid = os.getenv("API_KEY_VALID")
    if not api_key or api_key != valid:
        raise HTTPException(status_code=401, detail="Invalid or missing API key")
    return api_key


def verify_jwt(token: Optional[str] = Depends(oauth2_scheme)) -> dict:
    """Verify JWT bearer token; raises 401 if missing, invalid, or expired."""
    if not token:
        raise HTTPException(status_code=401, detail="Missing authorization token")
    try:
        payload = jwt.decode(
            token,
            os.getenv("JWT_SECRET"),
            algorithms=[os.getenv("JWT_ALGORITHM", "HS256")],
        )
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def create_access_token(subject: str, expires_minutes: int = 60) -> str:
    """Issue a signed JWT with sub and exp claims."""
    now = int(time.time())
    payload = {
        "sub": subject,
        "iat": now,
        "exp": now + expires_minutes * 60,
    }
    return jwt.encode(
        payload,
        os.getenv("JWT_SECRET"),
        algorithm=os.getenv("JWT_ALGORITHM", "HS256"),
    )


def authenticate_user(username: str, password: str) -> Optional[str]:
    """Return username if credentials match the dev fixture, else None."""
    hashed = _USERS.get(username)
    if not hashed:
        return None
    if not bcrypt.checkpw(password.encode(), hashed):
        return None
    return username
