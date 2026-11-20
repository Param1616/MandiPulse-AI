"""
MandiPulse AI – Authentication & RBAC Engine
Cryptographically secure password hashing (PBKDF2-SHA256), signed HMAC token handling,
and FastAPI role-based access control dependencies.
"""

import os
import time
import base64
import hmac
import hashlib
import json
from datetime import datetime, timezone
from typing import Optional, Dict, Any

from fastapi import Depends, HTTPException, status, Header
from sqlmodel import Session, select

from .database import get_session
from .models import User, Supplier, Buyer


# Secret key for HMAC token signing (can be overridden via env)
SECRET_KEY = os.getenv("MANDIPULSE_SECRET_KEY", "mandipulse_super_secure_jwt_secret_key_2026_sdg2_sdg12")
TOKEN_EXPIRY_SECONDS = 72 * 3600  # 72 hours


def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with 100,000 iterations and random 16-byte salt."""
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
    return f"pbkdf2:sha256:100000${salt.hex()}${dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against stored PBKDF2 hash using constant-time comparison."""
    try:
        parts = hashed_password.split("$")
        if len(parts) != 3:
            return False
        algo_iter, salt_hex, key_hex = parts
        salt = bytes.fromhex(salt_hex)
        expected_dk = bytes.fromhex(key_hex)
        dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, 100_000)
        return hmac.compare_digest(dk, expected_dk)
    except Exception:
        return False


def create_access_token(user: User, expires_in: int = TOKEN_EXPIRY_SECONDS) -> str:
    """Create a signed, tamper-proof bearer token with user identity and role."""
    payload = {
        "sub": user.id,
        "email": user.email,
        "role": user.role,
        "name": user.name,
        "supplier_id": user.supplier_id,
        "buyer_id": user.buyer_id,
        "exp": int(time.time()) + expires_in,
        "iat": int(time.time()),
    }
    payload_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode("utf-8").rstrip("=")
    
    signature = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(signature).decode("utf-8").rstrip("=")
    
    return f"{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and verify the signature and expiry of an access token."""
    try:
        parts = token.split(".")
        if len(parts) != 2:
            raise ValueError("Invalid token format")
        payload_b64, sig_b64 = parts
        
        # Verify signature
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
        # Add padding back if necessary
        sig_padding = "=" * (-len(sig_b64) % 4)
        provided_sig = base64.urlsafe_b64decode(sig_b64 + sig_padding)
        
        if not hmac.compare_digest(provided_sig, expected_sig):
            raise ValueError("Token signature verification failed")
            
        payload_padding = "=" * (-len(payload_b64) % 4)
        payload_bytes = base64.urlsafe_b64decode(payload_b64 + payload_padding)
        payload = json.loads(payload_bytes.decode("utf-8"))
        
        if time.time() > payload.get("exp", 0):
            raise ValueError("Token has expired")
            
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Authentication required: {str(exc)}",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user_optional(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_session),
) -> Optional[User]:
    """Optional user extractor (returns None if unauthenticated, doesn't throw)."""
    if not authorization:
        return None
    token = authorization
    if token.startswith("Bearer "):
        token = token[7:].strip()
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if not user_id:
            return None
        user = db.get(User, user_id)
        if not user or not user.is_active:
            return None
        return user
    except Exception:
        return None


def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_session),
) -> User:
    """Enforces authentication: extracts Bearer token, validates, and loads User."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header is missing",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization
    if token.startswith("Bearer "):
        token = token[7:].strip()
    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token contains no user identifier",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated")
    return user


def require_seller(user: User = Depends(get_current_user)) -> User:
    """Enforces role-based access control: user must be a seller or admin."""
    if user.role not in ("seller", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access restricted: This action requires a Seller/Farmer account.",
        )
    return user


def require_buyer(user: User = Depends(get_current_user)) -> User:
    """Enforces role-based access control: user must be a buyer or admin."""
    if user.role not in ("buyer", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access restricted: This action requires a Buyer/Kitchen account.",
        )
    return user
