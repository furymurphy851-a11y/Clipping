"""Zero-dependency password hashing (scrypt) and HMAC-SHA256 JWT-style token helpers."""

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Optional

AUTH_SECRET = os.getenv("CLIPFORGE_AUTH_SECRET", "clipforge-local-dev-secret-change-in-prod")
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 14  # 14 days


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return f"scrypt${salt}${base64.b64encode(dk).decode('ascii')}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, b64_dk = stored_hash.split("$", 2)
        if algo != "scrypt":
            return False
        expected = base64.b64decode(b64_dk.encode("ascii"))
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def create_access_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": int(time.time()) + TOKEN_TTL_SECONDS}
    body = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Optional[str]:
    try:
        body, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(AUTH_SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(actual_sig, expected_sig):
            return None
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return str(payload.get("sub"))
    except Exception:
        return None
