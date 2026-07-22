# Aegis — Architecture

## High-level

```
             ┌────────────────────┐     ┌─────────────────────┐
             │  Admin Dashboard    │     │  Customer Portal      │
             │     (Next.js)       │     │     (Next.js)          │
             └──────────┬───────────┘     └───────────┬─────────────┘
                        │           HTTPS / JWT        │
                        └───────────────┬───────────────┘
                                        │
  ┌──────────────────┐         ┌───────▼────────┐         ┌─────────────────────┐
  │  Desktop SaaS      │◄──────►│   AEGIS API     │◄───────►│  Stripe (billing)     │
  │  App + SDK         │  SDK   │   (NestJS)      │         └─────────────────────┘
  └──────────────────┘         └───┬────┬────┬────┘
                                    │    │    │
                      ┌─────────────┘    │    └─────────────┐
                      ▼                   ▼                   ▼
              ┌────────────────┐  ┌─────────────────┐  ┌──────────────────────┐
              │ PostgreSQL 18   │  │ Valkey / Redis    │  │ Signing Service /      │
              │ (Prisma 7)      │  │ (cache + BullMQ)   │  │ KMS (Ed25519 keys)     │
              └────────────────┘  └─────────────────┘  └──────────────────────┘
```

**Core principle**: NestJS is the single source of truth for identity *and* licensing. Everything else — both Next.js apps, and the Desktop SaaS app itself — is a client of that API. Nobody else touches the database directly, and nobody else stores a password.

This is a **modular monolith**, not microservices — one NestJS app with clean module boundaries (`identity/`, `licensing/`, `billing/`, `notifications/`, `audit/`). Split a module into its own service later only if scale genuinely demands it.

---

## 1. Authenticating the person — OAuth 2.0 Device Authorization Grant (RFC 8628)

The desktop app never sees a password and doesn't need an embedded browser or client secret. This is the same pattern the GitHub CLI and Docker Desktop use.

```
┌────────────┐         ┌──────────┐         ┌──────────────┐
│ Desktop    │         │ Aegis    │         │ Browser on   │
│ App + SDK  │         │ API      │         │ any device   │
└─────┬──────┘         └────┬─────┘         └──────┬───────┘
      │                     │                     │
      │ POST /oauth/device/code                   │
      ├────────────────────►│                     │
      │ {device_code, user_code,                  │
      │  verification_uri, expires_in, interval}  │
      │◄────────────────────┤                     │
      │                     │                     │
      │ Display: "Go to aegis.io/activate         │
      │  and enter ABCD-1234"                      │
      │                     │                     │
      │                     │   GET /activate      │
      │                     │◄────────────────────┤
      │                     │   user enters code   │
      │                     │   + logs in (passkey/TOTP)
      │                     │   + approves device  │
      │                     │   ──────────────────►│
      │                     │                     │
      │ POST /oauth/device/token (poll every `interval`)
      ├────────────────────►│                     │
      │  400 {error: "authorization_pending"}     │
      │◄────────────────────┤                     │
      │                     │                     │
      │   ... (user approves) ...                  │
      │                     │                     │
      │ POST /oauth/device/token                   │
      ├────────────────────►│                     │
      │  200 {access_token, refresh_token, ...}   │
      │◄────────────────────┤                     │
      │                     │                     │
      │ store tokens via Electron safeStorage      │
      │ (Keychain / DPAPI / libsecret)            │
```

**SDK reference**: `packages/license-sdk/src/device-auth.ts` — `startDeviceFlow()` + `pollDeviceToken()`.

**Why this and not embedded auth**: embedding a password field in a desktop shell is a phishing magnet (users can't verify they're typing into the real Aegis login). The Device Grant flow lets the user authenticate in a real browser — where they can see the URL bar, where their passkey autofill works, where conditional UI is supported — and the desktop app just receives the resulting tokens.

---

## 2. Validating the license — activation, certificate, heartbeat

### Activate (first run on a new machine)

```
POST /v1/licenses/activate
Headers: Authorization: Bearer <user access token>, Idempotency-Key: <uuid>
Body:
{
  "licenseKey": "AEGIS-7K2P-9XQR-4M1T-VBWZ",
  "fingerprint": "sha256:9f2c4e1a...",
  "machineName": "DESKTOP-J4KD91",
  "os": "windows-11",
  "appVersion": "3.4.1"
}

200 OK
{
  "activationId": "act_9k2n7x3q",
  "certificate": "<compact JWT, alg=EdDSA>",
  "expiresAt": "2027-01-15T00:00:00Z",
  "entitlements": { "seats": 5, "features": ["pro-export", "priority-sync"] },
  "nextHeartbeatBy": "2026-07-22T09:00:00Z"
}
```

- `fingerprint` is computed **client-side** by the SDK from a stable combination of hardware identifiers (machine GUID + disk serial + primary NIC MAC, etc.), hashed with SHA-256. **The raw identifiers never leave the machine.**
- The `certificate` is what actually unlocks the app offline. Decoded, its payload looks like:

```json
{
  "iss": "https://api.aegis.io",
  "sub": "lic_8h3n2k9p",
  "cust": "cus_2j9k4m1x",
  "fp": "sha256:9f2c4e1a...",
  "ent": { "seats": 5, "features": ["pro-export"] },
  "iat": 1753200000,
  "exp": 1784736000,
  "nonce": "b6f1e2a9..."
}
```

Signed with Ed25519 (`alg: EdDSA`). The SDK verifies it locally against a public key compiled into the app — **no network round-trip needed to grant access**.

**SDK reference**: `packages/license-sdk/src/certificate.ts` — `verifyCertificate()`, `signCertificate()`.

### Heartbeat (background, every `heartbeatHours`)

```
POST /v1/licenses/heartbeat
Headers: Authorization: Bearer <user access token>, Idempotency-Key: <uuid>
Body: { "certificate": "<cached cert>", "fingerprint": "sha256:..." }

200 OK
{
  "certificate": "<refreshed cert, or null if unchanged>",
  "expiresAt": "2027-01-15T00:00:00Z",
  "pendingCommand": null  // or a Section 9.4 remote command, if any
}
```

If the server is unreachable, the SDK keeps using the last valid certificate until `expiresAt + gracePeriodDays`, then soft-locks (warn → restrict advanced features → hard-lock), never an abrupt crash.

**SDK reference**: `packages/license-sdk/src/heartbeat.ts` — `HeartbeatScheduler` with grace-window escalation state machine.

### Clock-rollback detection

The SDK stores the last known-good server timestamp (from the heartbeat response's `Date` header or `iat` claim) and rejects a system clock that jumps backward past it. This defeats the classic trial-reset-via-clock-rollback attack.

**SDK reference**: `packages/license-sdk/src/tamper.ts` — `detectClockRollback()`.

---

## 3. Remote commands (Lock / Wipe) — Section 9.4

Delivered instantly over the same WebSocket/SSE channel used for revocation push; if the app is offline, the command is attached to the next heartbeat response, so a command issued while a machine is disconnected still lands as soon as it reconnects.

```
Admin action → POST /v1/admin/machines/{machineId}/commands
{ "type": "LOCK", "reason": "payment_failed" }
```

```
Server → SDK (pushed, or attached to heartbeat response):
{
  "command": "WIPE_LICENSE",
  "commandId": "cmd_9j3p6r2k",
  "reason": "tamper_confirmed",
  "issuedAt": "2026-07-22T10:00:00Z"
}
```

SDK behavior on `WIPE_LICENSE`:
1. Delete the local certificate, cached tokens, and local license config.
2. Mark itself unlicensed.
3. Refuse to launch the app's main functionality.
4. Show a message pointing the user to support.
5. `POST /v1/licenses/commands/{commandId}/ack` so the dashboard shows it as executed, not just sent.

`LOCK` / `UNLOCK` follow the same delivery and acknowledgment path but are non-destructive and instantly reversible.

### Escalation ladder

| Step | Effect | Reversibility |
|---|---|---|
| **Flag** | Tamper signal reported; no user-visible effect | n/a |
| **Warn** | In-app notice; app still works | Auto-clears when issue clears |
| **Lock** | App refuses to run (or drops to read-only) | Instant admin unlock |
| **Wipe** | Local cert/tokens/config deleted; app refuses to run until re-activation | Hardest to walk back — **require explicit admin action (dual control default)** |

### Scope enforcement (Section 16)

`WIPE_LICENSE` is the single highest-liability feature in the spec. The scope is enforced in code, not just policy:

- The wipe callback in the SDK host can ONLY receive a `WipeTargets` shape containing `{ certificate: boolean, tokens: boolean, config: boolean }`.
- There is **no** `userDocuments: true` field. There is **no** `arbitraryPaths: string[]` field. The type system refuses to express "wipe everything".
- This is defence-in-depth on top of code review: even a buggy host implementation cannot reach beyond the licensed app's own sandbox.

**SDK reference**: `packages/license-sdk/src/lock-wipe.ts` — `handleRemoteCommand()` + `assertWipeScope()`.

---

## 4. Wallet & billing — Stripe + NOWPayments feeding the same ledger

Each customer has one prepaid **Wallet** with a materialized `balanceCents`. The balance is always a derived sum of an append-only `WalletTransaction` ledger — **never written directly from application code**.

```
Add Balance flow (crypto):
  customer picks coin (BTC/ETH/USDT/...)
  → NOWPayments returns deposit address + invoice
  → customer pays
  → NOWPayments fires IPN webhook on confirmation
  → Aegis verifies the IPN signature (NOWPayments' documented scheme)
  → atomically inserts a CONFIRMED WalletTransaction AND updates Wallet.balanceCents
    in ONE DB transaction
  → if the IPN fires twice (retries are real), the unique providerRef constraint
    makes the second insert a no-op
```

The same flow for Stripe (card) — Checkout session → `checkout.session.completed` webhook → atomic ledger insert + balance update. One "Add Balance" screen in the customer portal with a payment-method picker.

**Compliance flag**: once you're custodying customer funds (even indirectly via a processor), money-transmission/AML/KYC obligations can apply depending on jurisdiction and volume. Have legal counsel sign off on deposit limits and any KYC thresholds before going live with real money.

**Schema reference**: `docs/schema.prisma` — `Wallet` + `WalletTransaction` (with the `@@index([provider, providerRef])` for the hot NOWPayments IPN lookup path).

---

## 5. Audit trail — immutable, append-only

Every sensitive mutation (license issue/revoke/suspend/extend, machine lock/wipe, role change, API key creation, customer impersonation, wallet credit/refund) writes a row to `AuditLog`.

- **Append-only**: no `UPDATE` or `DELETE` is permitted from the app layer. Enforced via Postgres `GRANT` — the app role has `INSERT` + `SELECT` only on this table.
- **Correlation**: every row carries `actorId`, `targetType`, `targetId`, `ip`, `userAgent`, `metadata` (JSON), and `createdAt`.
- **Indexed** for the hot paths: `[targetType, targetId]` (detail drawer lookups), `[actorId]` (user activity), `[createdAt]` (timeline), `[organizationId, createdAt]` (per-org filtering).

This is engineered so a **SOC 2 Type II / ISO 27001** audit is realistic later — building it this way doesn't itself grant certification; that still requires an actual third-party audit.

---

## 6. i18n — five locales, full RTL

| Code | Language | Direction | Plural forms |
|---|---|---|---|
| `en` | English | LTR | 2 (one/other) |
| `fr` | French | LTR | 2 (one/other) |
| `ar` | Modern Standard Arabic | **RTL** | **6** (zero/one/two/few/many/other) |
| `ru` | Russian | LTR | 3 (one/few/many) |
| `zh-Hans` | Chinese Simplified | LTR | 1 |

- **Routing (target)**: `next-intl`'s `[locale]` segment — `/en/...`, `/fr/...`, `/ar/...`, `/ru/...`, `/zh-Hans/...` — across both `apps/admin` and `apps/portal`. Locale negotiation via middleware: `Accept-Language` on first visit, then the signed-in user's stored `locale` preference overrides it.
- **RTL is a layout mode, not a locale flag**: `<html dir="rtl">` set in the root layout when `locale === 'ar'`, combined with CSS-logical-properties discipline (Section 6.1 of the master spec). Directional icons (back/forward chevrons, arrows) flip; non-directional icons (checkmarks, bells, lock icons) do not.
- **Pluralization**: ICU MessageFormat (six forms for Arabic). Never hand-rolled `count === 1 ? x : y` — it breaks immediately outside English.
- **Locale-aware formatting**: `Intl.NumberFormat` / `Intl.DateTimeFormat` everywhere a number, date, or currency appears — never hardcoded `$${amount}` or `MM/DD/YYYY`.
- **Backend (target)**: `nestjs-i18n` for API error messages and validation messages, sharing one message-key vocabulary with the frontend.

**Reference**: `src/lib/i18n.ts` (5-locale catalog) · `src/lib/format.ts` (`Intl.*` helpers) · `src/components/aegis/locale-provider.tsx` (context + RTL switching + ICU pluralization).

---

## 7. The Desktop SDK contract

The wire protocol above is the actual contract. Every platform with an HTTP client, SHA-256, and Ed25519 verification can implement it:

| Platform | Approach |
|---|---|
| **Electron** | `npm install @aegis/license-sdk` — it's just Node. Use `safeStorage` for token storage. |
| **Tauri (JS layer)** | Same SDK from the webview. |
| **Tauri (native Rust)** | `ed25519-dalek` crate + Tauri's secure-storage plugin. |
| **.NET** | `Aegis.LicenseClient` wrapper. Ed25519 via `NSec.Cryptography` (libsodium-backed). Tokens via `ProtectedData` (DPAPI). |
| **Other native** | Implement directly against the documented REST contract. Mature Ed25519 library + OS credential vault. |

**Reference**: `packages/license-sdk/` — full TypeScript implementation.
