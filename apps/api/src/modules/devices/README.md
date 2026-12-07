# Devices Module (`src/modules/devices`)

Manages Android relay devices, pairing-code exchange, HMAC heartbeats, allowed notification package sync, and device health telemetry.

## Device Endpoints
- `POST /v1/device/pair` (public with pairing code) -> `{ device_id, device_secret, allowed_packages }`
- `POST /v1/device/heartbeat` (Device HMAC) -> updates battery, network, `notif_access`, `app_version`, and Redis-cached `queue_depth`
- `GET /v1/device/config` (Device HMAC) -> returns `allowed_packages`

## Admin Endpoints
- `GET /v1/admin/devices` (supports `?export=csv`)
- `GET /v1/admin/merchants/:merchantId/devices`
- `POST /v1/admin/merchants/:merchantId/devices`
- `POST /v1/admin/devices/:id/disable`
- `POST /v1/admin/devices/:id/enable`
- `POST /v1/admin/devices/:id/re-pair` (resets device HMAC secret & issues fresh 8-digit pairing code)
