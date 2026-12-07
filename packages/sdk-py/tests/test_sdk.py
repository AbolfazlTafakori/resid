import hashlib
import hmac
import json
import unittest
from urllib.parse import urlencode

from resid_sdk import (
    ResidApiError,
    ResidClient,
    build_return_url,
    compute_hmac_sha256_hex,
    verify_return_sig,
    verify_telegram_web_app_data,
    verify_webhook_signature,
)


class ResidSdkPythonTest(unittest.TestCase):
    def test_rfc_4231_hmac_sha256_vectors(self) -> None:
        # RFC 4231 Test Case 1
        self.assertEqual(
            compute_hmac_sha256_hex(b"Hi There", bytes.fromhex("0b" * 20)),
            "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
        )
        # RFC 4231 Test Case 2
        self.assertEqual(
            compute_hmac_sha256_hex(b"what do ya want for nothing?", b"Jefe"),
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
        )
        # RFC 4231 Test Case 3
        self.assertEqual(
            compute_hmac_sha256_hex(bytes.fromhex("dd" * 50), bytes.fromhex("aa" * 20)),
            "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe",
        )

    def test_verify_webhook_signature(self) -> None:
        secret = "rwh_py_test_secret_123"
        raw_body = json.dumps(
            {
                "id": "00000000-0000-4000-8000-000000000001",
                "event": "payment_link.paid",
                "created_at": "2026-12-07T06:00:00.000Z",
                "data": {"payment_link_id": "pl_1234", "total_rial": 10182, "status": "paid"},
            },
            separators=(",", ":"),
        )
        now = 1796600000
        sig = f"sha256={compute_hmac_sha256_hex(f'{now}.{raw_body}', secret)}"
        headers = {"X-Resid-Signature": sig, "X-Resid-Timestamp": str(now)}

        self.assertTrue(verify_webhook_signature(raw_body, headers, secret, now_seconds=now + 30))
        self.assertFalse(verify_webhook_signature(raw_body, headers, secret, now_seconds=now + 310))
        self.assertFalse(verify_webhook_signature(raw_body + " ", headers, secret, now_seconds=now))

    def test_verify_telegram_web_app_data(self) -> None:
        bot_token = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
        auth_date = 1796600000
        user_json = json.dumps({"id": 771122, "first_name": "Sara"}, separators=(",", ":"))
        dcs = f"auth_date={auth_date}\nquery_id=QID1\nuser={user_json}"
        sk = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
        h = hmac.new(sk, dcs.encode("utf-8"), hashlib.sha256).hexdigest()

        init_data = urlencode(
            {"query_id": "QID1", "user": user_json, "auth_date": str(auth_date), "hash": h}
        )
        ok, params = verify_telegram_web_app_data(init_data, bot_token, now_seconds=auth_date + 60)
        self.assertTrue(ok)
        self.assertEqual(params["query_id"], "QID1")

        bad_ok, _ = verify_telegram_web_app_data(
            init_data.replace("QID1", "QID2"), bot_token, now_seconds=auth_date + 60
        )
        self.assertFalse(bad_ok)

    def test_client_link_lifecycle(self) -> None:
        calls: list[tuple[str, str, dict[str, str]]] = []

        def fake_transport(method: str, url: str, headers: dict[str, str], _body: bytes | None, _t: float):
            calls.append((method, url, headers))
            if url.endswith("/v1/payment-links"):
                return 201, {
                    "id": "K9vP2mNxQ8rT4wYb7cJd3fGh",
                    "url": "https://pay.resid.ir/p/K9vP2mNxQ8rT4wYb7cJd3fGh",
                    "order_id": "ord-1",
                    "order_ref": "PY-1",
                    "base_amount_rial": 10000,
                    "total_amount_rial": 10182,
                    "code": 182,
                    "expires_at": "2026-12-07T06:15:00.000Z",
                    "card_number_masked": "6037-99**-****-1234",
                }
            if "/poll?" in url:
                return 200, {"status": "paid", "total_rial": 10182, "inbound_source": "sms"}
            if url.endswith("/v1/payment-links/err/status"):
                return 404, {"code": "PAYMENT_LINK_NOT_FOUND", "detail": "Not found"}
            return 200, {"id": "K9vP2mNxQ8rT4wYb7cJd3fGh", "status": "cancelled"}

        client = ResidClient("rk_demo_001", "rsk_secret", "https://api.resid.ir", transport=fake_transport)
        link = client.create_link(10000, order_ref="PY-1")
        self.assertEqual(link["id"], "K9vP2mNxQ8rT4wYb7cJd3fGh")
        self.assertIn("X-Signature", calls[0][2])

        polled = client.poll_status(link["id"], timeout_seconds=1.0)
        self.assertEqual(polled["status"], "paid")

        cancelled = client.cancel_link(link["id"])
        self.assertEqual(cancelled["status"], "cancelled")

        with self.assertRaises(ResidApiError) as ctx:
            client.get_status("err")
        self.assertEqual(ctx.exception.code, "PAYMENT_LINK_NOT_FOUND")

    def test_build_and_verify_return_url(self) -> None:
        secret = "rwh_return_test_secret_12345"
        signed = build_return_url(
            "https://shop.ir/callback?foo=1",
            order_ref="ORD-9001",
            status="paid",
            total_rial=150045,
            webhook_secret=secret,
        )
        self.assertTrue(verify_return_sig(signed, secret))
        self.assertFalse(verify_return_sig(signed.replace("150045", "150046"), secret))
        self.assertFalse(verify_return_sig(signed, "wrong_secret"))


if __name__ == "__main__":
    unittest.main()
