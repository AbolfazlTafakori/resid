from __future__ import annotations

import hashlib
import hmac
import time
from typing import Mapping
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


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


def build_return_url(
    callback_url: str,
    order_ref: str,
    status: str,
    total_rial: int | str,
    webhook_secret: str,
) -> str:
    """Append signed query parameters (?order_ref=&status=&total_rial=&sig=) onto callback_url."""
    total_str = str(total_rial)
    canonical = f"order_ref={order_ref}&status={status}&total_rial={total_str}"
    sig = compute_hmac_sha256_hex(canonical, webhook_secret)
    parts = urlsplit(callback_url)
    existing = dict(parse_qsl(parts.query, keep_blank_values=True))
    existing.update(
        {
            "order_ref": order_ref,
            "status": status,
            "total_rial": total_str,
            "sig": sig,
        }
    )
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(existing), parts.fragment))


def verify_return_sig(url_or_params: str | Mapping[str, object], webhook_secret: str) -> bool:
    """Verify the HMAC-SHA256 `sig` parameter on a checkout return callback URL or params mapping."""
    if not webhook_secret:
        return False

    if isinstance(url_or_params, str):
        query_source = urlsplit(url_or_params).query if "?" in url_or_params else url_or_params.lstrip("?")
        raw_params = dict(parse_qsl(query_source, keep_blank_values=True))
        order_ref = str(raw_params.get("order_ref") or "")
        status = str(raw_params.get("status") or "")
        total_rial = str(raw_params.get("total_rial") or "")
        sig = str(raw_params.get("sig") or "")
    else:
        order_ref = str(url_or_params.get("order_ref") or url_or_params.get("orderRef") or "")
        status = str(url_or_params.get("status") or "")
        raw_total = url_or_params.get("total_rial")
        if raw_total is None:
            raw_total = url_or_params.get("totalRial")
        total_rial = "" if raw_total is None else str(raw_total)
        sig = str(url_or_params.get("sig") or "")

    if not order_ref or not status or not total_rial or not sig:
        return False

    canonical = f"order_ref={order_ref}&status={status}&total_rial={total_rial}"
    expected = compute_hmac_sha256_hex(canonical, webhook_secret)
    return hmac.compare_digest(expected.lower().encode("utf-8"), sig.strip().lower().encode("utf-8"))
