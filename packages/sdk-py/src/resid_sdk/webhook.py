from __future__ import annotations

import hashlib
import hmac
import time
from typing import Mapping


def compute_hmac_sha256_hex(message: bytes | str, secret: bytes | str) -> str:
    msg_bytes = message.encode("utf-8") if isinstance(message, str) else message
    key_bytes = secret.encode("utf-8") if isinstance(secret, str) else secret
    return hmac.new(key_bytes, msg_bytes, hashlib.sha256).hexdigest()


def verify_webhook_signature(
    raw_body: bytes | str,
    headers: Mapping[str, str],
    secret: str,
    *,
    tolerance_seconds: int = 300,
    now_seconds: int | None = None,
) -> bool:
    """Verify Resid outbox webhook signature: HMAC-SHA256(f"{timestamp}.{raw_body}")."""
    if not secret:
        return False

    lowered = {k.lower(): v for k, v in headers.items()}
    sig_header = lowered.get("x-resid-signature", "").strip().lower()
    ts_header = lowered.get("x-resid-timestamp", "").strip()
    if not sig_header or not ts_header or not ts_header.isdigit():
        return False

    ts_val = int(ts_header)
    current = int(time.time()) if now_seconds is None else now_seconds
    if abs(current - ts_val) > tolerance_seconds:
        return False

    body_text = raw_body.decode("utf-8") if isinstance(raw_body, bytes) else raw_body
    expected = f"sha256={compute_hmac_sha256_hex(f'{ts_header}.{body_text}', secret)}"
    return hmac.compare_digest(expected.encode("utf-8"), sig_header.encode("utf-8"))
