from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable

from .webhook import compute_hmac_sha256_hex

HttpTransport = Callable[[str, str, dict[str, str], bytes | None, float], tuple[int, dict[str, Any] | None]]


class ResidApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: Any = None) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.details = details


def _default_urllib_transport(
    method: str,
    url: str,
    headers: dict[str, str],
    body: bytes | None,
    timeout: float,
) -> tuple[int, dict[str, Any] | None]:
    req = urllib.request.Request(url=url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            raw = resp.read()
            return status, (json.loads(raw.decode("utf-8")) if raw else None)
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        parsed: dict[str, Any] | None = None
        if raw:
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except json.JSONDecodeError:
                parsed = None
        return exc.code, parsed


class ResidClient:
    """Typed HTTP client for Resid payment links, status polling, and webhook management."""

    def __init__(
        self,
        api_id: str,
        api_secret: str,
        base_url: str = "https://api.resid.ir",
        *,
        timeout_seconds: float = 15.0,
        transport: HttpTransport | None = None,
    ) -> None:
        self.api_id = api_id
        self.api_secret = api_secret
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self._transport = transport or _default_urllib_transport

    def _request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        extra_headers: dict[str, str] | None = None,
        signed: bool = True,
        timeout_override: float | None = None,
    ) -> tuple[int, dict[str, Any] | None]:
        raw_body = json.dumps(payload, separators=(",", ":")) if payload is not None else ""
        headers: dict[str, str] = {"Content-Type": "application/json", "Accept": "application/json"}
        if signed:
            ts = str(int(time.time()))
            sig = compute_hmac_sha256_hex(f"{raw_body}{ts}", self.api_secret)
            headers["X-Api-Id"] = self.api_id
            headers["X-Timestamp"] = ts
            headers["X-Signature"] = sig
        if extra_headers:
            headers.update(extra_headers)

        body_bytes = raw_body.encode("utf-8") if payload is not None else None
        status, data = self._transport(
            method,
            f"{self.base_url}{path}",
            headers,
            body_bytes,
            timeout_override or self.timeout_seconds,
        )
        if status >= 400:
            code = str((data or {}).get("code", "API_ERROR"))
            detail = str((data or {}).get("detail") or (data or {}).get("title") or f"HTTP {status}")
            raise ResidApiError(status=status, code=code, message=detail, details=data)
        return status, data

    def create_link(
        self,
        base_amount_rial: int,
        *,
        order_ref: str | None = None,
        callback_url: str | None = None,
        customer_ref: str | None = None,
        metadata: dict[str, Any] | None = None,
        ttl_seconds: int | None = None,
        card_id: str | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"base_amount_rial": base_amount_rial}
        if order_ref is not None:
            body["order_ref"] = order_ref
        if callback_url is not None:
            body["callback_url"] = callback_url
        if customer_ref is not None:
            body["customer_ref"] = customer_ref
        if metadata is not None:
            body["metadata"] = metadata
        if ttl_seconds is not None:
            body["ttl_seconds"] = ttl_seconds
        if card_id is not None:
            body["card_id"] = card_id

        extra = {"X-Idempotency-Key": idempotency_key} if idempotency_key else None
        _, data = self._request("POST", "/v1/payment-links", body, extra_headers=extra)
        return data or {}

    def get_status(self, payment_link_id: str) -> dict[str, Any]:
        encoded = urllib.parse.quote(payment_link_id, safe="")
        _, data = self._request("GET", f"/v1/payment-links/{encoded}/status")
        return data or {}

    def poll_status(
        self,
        payment_link_id: str,
        *,
        after: str | None = None,
        timeout_seconds: float = 25.0,
    ) -> dict[str, Any]:
        encoded = urllib.parse.quote(payment_link_id, safe="")
        deadline = time.monotonic() + timeout_seconds
        cursor = after

        while True:
            remaining_ms = max(200, min(25_000, int((deadline - time.monotonic()) * 1000)))
            qs: dict[str, str] = {"wait_ms": str(remaining_ms)}
            if cursor:
                qs["after"] = cursor
            query = urllib.parse.urlencode(qs)
            status, data = self._request(
                "GET",
                f"/v1/public/payment-links/{encoded}/poll?{query}",
                signed=False,
                timeout_override=max(5.0, remaining_ms / 1000.0 + 3.0),
            )
            if status == 200 and data:
                if isinstance(data.get("updated_at"), str):
                    cursor = data["updated_at"]
                if data.get("status") != "pending" or time.monotonic() >= deadline:
                    return data
            if time.monotonic() >= deadline:
                return self.get_status(payment_link_id)

    def cancel_link(self, payment_link_id: str) -> dict[str, Any]:
        encoded = urllib.parse.quote(payment_link_id, safe="")
        _, data = self._request("POST", f"/v1/payment-links/{encoded}/cancel", {})
        return data or {}

    def create_webhook_endpoint(
        self,
        url: str,
        *,
        events: list[str] | None = None,
        description: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"url": url, "events": events or []}
        if description is not None:
            body["description"] = description
        _, data = self._request("POST", "/v1/webhooks", body)
        return data or {}

    def list_events(
        self,
        *,
        payment_link_id: str | None = None,
        event: str | None = None,
        page: int = 1,
        limit: int = 25,
    ) -> dict[str, Any]:
        params: dict[str, str] = {"page": str(page), "limit": str(limit)}
        if payment_link_id:
            params["payment_link_id"] = payment_link_id
        if event:
            params["event"] = event
        _, data = self._request("GET", f"/v1/events?{urllib.parse.urlencode(params)}")
        return data or {"items": [], "total": 0}

    def replay_event(self, event_id: str) -> dict[str, Any]:
        encoded = urllib.parse.quote(event_id, safe="")
        _, data = self._request("POST", f"/v1/events/{encoded}/replay", {})
        return data or {}
