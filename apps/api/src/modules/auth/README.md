# Auth Module (`src/modules/auth`)

Admin authentication using scrypt password verification, RFC 6238 TOTP 2FA, JWT access/refresh tokens (`httpOnly` cookies + BFF forwarding), and merchant-scoped RBAC.

## Endpoints
- `POST /v1/admin/auth/login` — verifies email/password + optional `totp_code`.
- `POST /v1/admin/auth/refresh` — rotates access and refresh JWTs.
- `POST /v1/admin/auth/logout` — clears session cookies.
- `GET /v1/admin/auth/me` — returns active user, merchant memberships, and tenancy mode.
- `POST /v1/admin/auth/totp/setup` — creates pending Base32 TOTP secret + `otpauth://` URI.
- `POST /v1/admin/auth/totp/verify` — confirms TOTP code and persists sealed secret on user.
