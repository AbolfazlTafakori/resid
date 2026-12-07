from __future__ import annotations

import hashlib
import hmac
import time
from urllib.parse import parse_qsl


def verify_telegram_web_app_data(
    init_data: str,
    bot_token: str,
    *,
    max_age_seconds: int = 86_400,
    now_seconds: int | None = None,
) -> tuple[bool, dict[str, str]]:
    """Validate Telegram Mini App `initData` HMAC-SHA256 signature."""
    if not init_data or not bot_token:
        return False, {}

    parsed = dict(parse_qsl(init_data, keep_blank_values=True))
    presented_hash = parsed.get("hash", "").lower()
    if not presented_hash:
        return False, {}

    if max_age_seconds > 0 and "auth_date" in parsed:
        try:
            auth_date = int(parsed["auth_date"])
        except ValueError:
            return False, {}
        current = int(time.time()) if now_seconds is None else now_seconds
        if current - auth_date > max_age_seconds:
            return False, {}

    data_check_string = "\n".join(
        f"{k}={v}" for k, v in sorted(parsed.items(), key=lambda kv: kv[0]) if k != "hash"
    )
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    expected = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    ok = hmac.compare_digest(expected.encode("utf-8"), presented_hash.encode("utf-8"))
    return (ok, parsed) if ok else (False, {})
