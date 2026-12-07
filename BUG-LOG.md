# Resid — Phase 4 Bug Log (`BUG-LOG.md`)

Chronological record of real defects surfaced during Phase 4 emulator execution, security auditing, static analysis, and concurrency testing, along with fixes and regression verification.

---

## 1. Android `kotlinx.serialization` `explicitNulls = true` Breaking Device Pairing (`A4`)
- **Discovered**: First live emulator pairing attempt (`POST /v1/device/pair`) rejected with `400 VALIDATION_ERROR`.
- **Root Cause**: `kotlinx.serialization` defaults to `explicitNulls = true`, emitting `"sim_label": null`, `"dev_override": null`, and `"dev_override_code": null` in JSON request bodies while the API Zod DTO schemas used `.optional()` (accepting `undefined` / omitted keys, rejecting JSON `null`).
- **Fix**: Set `explicitNulls = false` in [`NetworkModule.provideJson()`](file:///d:/Project%20File/Cart/apps/android/app/src/main/java/ir/resid/app/di/NetworkModule.kt).
- **Regression Test & Proof**: Added `jsonOmitsNullOptionalFieldsSoZodValidationAcceptsRequests` in [`PairingErrorMapperTest.kt`](file:///d:/Project%20File/Cart/apps/android/app/src/test/java/ir/resid/app/PairingErrorMapperTest.kt) (`4/4` tests passed) and completed live emulator pairing `53336301` (`status = active`).

## 2. `redos-detector` False-Positive Rejections on Linear Iranian Bank SMS Regexes (`B1`)
- **Discovered**: Valid linear bank SMS regexes—including all 21 seeded `BANK_CATALOG` patterns and integration test `T12`—returned `timedOut` with non-empty `trails` under `isSafePattern(pattern)` and were rejected.
- **Root Cause**: `redos-detector` automatically prepends `[^]*?` when validating unanchored regular expressions, causing benign multi-field SMS patterns to exceed default backtracking search limits even though execution is strictly linear.
- **Fix**: Added structural nested-quantifier / overlapping-alternation static scanning (`scanPatternToken`) and anchored `isSafePattern('^(?:' + normalized + ')', { maxScore: 500, maxSteps: 10_000, timeout: 120 })`, backed by runtime bounded execution (`execRegexBounded`) in [`bank-parser.ts`](file:///d:/Project%20File/Cart/apps/api/src/modules/bank-patterns/bank-parser.ts).
- **Regression Test & Proof**: [`bank-parser.spec.ts`](file:///d:/Project%20File/Cart/apps/api/test/unit/bank-parser.spec.ts) (`5/5` passed) rejects `(a|aa)+$` and `(.*a){10}$`, allows all 21 `BANK_CATALOG` patterns + `T12` patterns; [`test-bank-samples.ts`](file:///d:/Project%20File/Cart/scripts/test-bank-samples.ts) passed `21/21` banks (`63/63` samples).

## 3. Parallel Reserve Amount Collision & Rate-Limit Exhaustion (`D1`)
- **Discovered**: Stress-testing 50 concurrent order reservations with identical base amounts (`D1 Parallel Reserve`) stressed both unique total selection and merchant API rate limits during full integration runs.
- **Root Cause & Fix**: [`OrdersRepository.tryInsertReservation`](file:///d:/Project%20File/Cart/apps/api/src/modules/orders/orders.repository.ts) atomically enforces `ON CONFLICT (merchant_id, card_id, total_amount_rial) WHERE status IN ('pending', 'cooling') DO NOTHING` so colliding candidates retry deterministically; integration test harness caches admin auth tokens (`cachedAdminToken`) and raises test merchant `rateLimitPerMin: 500` so legitimate 50-parallel test bursts aren't throttled by `429`.
- **Regression Test & Proof**: Integration test `D1 Parallel Reserve: 50 parallel orders with identical base amount return 50 unique totals` in [`payment-flow.integration.spec.ts`](file:///d:/Project%20File/Cart/apps/api/test/integration/payment-flow.integration.spec.ts) passed (`21/21`).

## 4. Jalali Leap Day (`1403/12/30`) & Asia/Tehran Boundary Edge Cases (`D3`)
- **Discovered**: Admin UI Jalali date formatting required verification around Persian leap day `1403/12/30` and UTC `.999Z` -> `+03:30` day rollover.
- **Fix & Verification**: Fixed formatting logic in [`apps/admin/src/lib/format.ts`](file:///d:/Project%20File/Cart/apps/admin/src/lib/format.ts) and added unit tests in [`apps/admin/test/jalali-date.spec.ts`](file:///d:/Project%20File/Cart/apps/admin/test/jalali-date.spec.ts) (`3/3` passed).

## 5. Worker Webhook Idempotency & Order Expiry Concurrency (`D2`, `D5`, `D7`)
- **Fix & Verification**: [`WebhookDeliveryProcessor`](file:///d:/Project%20File/Cart/apps/api/src/worker/webhook-delivery.processor.ts) skips already-`sent` deliveries and signs replayed/retried deliveries cleanly (`3x 500 -> 4th 200`, `5x 500` dead-letter -> manual replay); [`OrderExpiryProcessor`](file:///d:/Project%20File/Cart/apps/api/src/worker/order-expiry.processor.ts) guards expiry/cooldown state transitions cleanly under locking (`webhooks-and-workers.spec.ts` `3/3`, `payment-flow.integration.spec.ts` `T9 & B5`, `D2`).

## 6. `verify-all.ps1` `tsx` Workspace Filter Resolution
- **Discovered**: Initial `verify-all.ps1` run failed at the bank corpus step because `tsx` is installed in `@resid/db`, not `@resid/api`.
- **Fix**: Updated [`scripts/verify-all.ps1`](file:///d:/Project%20File/Cart/scripts/verify-all.ps1) to invoke `pnpm --filter @resid/db exec tsx ../../scripts/test-bank-samples.ts`; subsequent full run passed all gates cleanly (`exit 0`).

---

## Environmental Observations (Not App Bugs)
- **Android 34 Emulator Airplane Mode**: `cmd connectivity airplane-mode enable` disconnects the emulator's virtual GSM radio, blocking `adb emu sms send`. Disconnecting IP interfaces (`svc wifi disable && svc data disable`) verified offline queueing cleanly.
- **Emulator SwiftShader System UI ANR (`A12`)**: A transient emulator `Process system isn't responding` dialog overlaid the system `PackageInstallerActivity` `[Update]` button after SHA-256 verification and installer launch.
