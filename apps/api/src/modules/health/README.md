# Health Module (`src/modules/health`)

Exposes public liveness/readiness probes and internal Prometheus metrics.

## Endpoints
- `GET /healthz` (public): process liveness check.
- `GET /readyz` (public): verifies PostgreSQL (`SELECT 1`) and Redis (`PING`) connectivity.
- `GET /metrics` (internal token via `X-Metrics-Token` or `Authorization: Bearer`): Prometheus text metrics.
