# @aegis/license-sdk

> Embeddable TypeScript SDK for the [Aegis](../../README.md) licensing platform.

The SDK is what `[[COMPANY_NAME]]`'s Desktop SaaS app `npm install`s (or calls over HTTP) to talk to Aegis. It wraps four flows behind a small, well-typed client:

1. **Authenticating the person** — OAuth 2.0 Device Authorization Grant (RFC 8628), the same pattern the GitHub CLI and Docker Desktop use. The desktop app never sees a password and doesn't need an embedded browser.
2. **Activating the license** — POSTs to `/v1/licenses/activate` with a SHA-256 hardware fingerprint (raw identifiers never leave the machine), receives a cryptographically signed offline certificate (Ed25519 / EdDSA).
3. **Validating locally** — verifies the certificate's signature against an embedded public key, **in milliseconds, with zero network round-trips required to unlock the app**.
4. **Heartbeating** — every `heartbeatHours`, the SDK re-validates with the server to catch revocations, plan changes, or remote commands. If unreachable, it enters a configurable offline grace window before soft-locking features (never an abrupt crash).

Plus the tightly-scoped remote command handler — `LOCK` is reversible; `WIPE_LICENSE` is restricted to the licensed app's own local state and requires explicit admin action (dual control by default).

## Install

```bash
npm install @aegis/license-sdk
# or
pnpm add @aegis/license-sdk
```

## Quickstart (Electron)

```typescript
import { AegisClient, MemoryStorage } from '@aegis/license-sdk';
import { safeStorage } from 'electron';

// 1. Wire up Electron's safeStorage as the secure credential store.
const electronBackend = {
  async get(key) {
    const buf = readFromDisk(key); // your responsibility
    return buf && safeStorage.isEncryptionAvailable() ? safeStorage.decrypt(buf) : null;
  },
  async set(key, value) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('safeStorage unavailable');
    writeToDisk(key, safeStorage.encrypt(value));
  },
  async delete(key) { unlinkFromDisk(key); },
};

// 2. Construct the client. The public key is compiled in at build time —
//    NEVER ship the private key in the SDK.
const aegis = new AegisClient({
  apiBaseUrl: 'https://api.aegis-demo.io',
  publicKey: PUBLIC_KEY_BYTES, // 32 raw bytes
  storage: electronBackend,
});

// 3. Authenticate the user via Device Authorization Grant.
const handle = await aegis.startDeviceAuth('desktop-app-client-id');
showUserCode(handle.response.user_code, handle.response.verification_uri);
// "Go to aegis-demo.io/activate and enter ABCD-1234"
const tokens = await aegis.completeDeviceAuth(handle);
await aegis.storeTokens(tokens);

// 4. Compute the machine fingerprint (client-side — raw IDs never leave).
const fingerprint = aegis.computeFingerprint({
  machineGuid: process.platform === 'win32' ? readMachineGuid() : undefined,
  machineId: process.platform === 'linux' ? readMachineId() : undefined,
  platformUuid: process.platform === 'darwin' ? readPlatformUuid() : undefined,
  diskSerial: readDiskSerial(),
  primaryNicMac: readPrimaryNicMac(),
});

// 5. Activate the license. The SDK verifies the returned certificate locally.
const activation = await aegis.activate('AEGIS-7K2P-9XQR-4M1T-VBWZ', fingerprint, {
  machineName: os.hostname(),
  os: `${process.platform}-${process.getSystemVersion?.() ?? 'unknown'}`,
  appVersion: app.getVersion(),
});
console.log('Unlocked:', activation.payload.ent.features);

// 6. Start the heartbeat loop.
const scheduler = aegis.startHeartbeat({
  heartbeatIntervalMs: 24 * 3600_000, // from the policy
  gracePeriodMs: 7 * 24 * 3600_000,   // from the policy
  onCommand: async (cmd) => {
    const { handleRemoteCommand } = await import('@aegis/license-sdk/lock-wipe');
    await handleRemoteCommand(cmd, {
      wipeLocalState: async (targets) => {
        if (targets.certificate) await deleteFile('license.cert');
        if (targets.tokens) await deleteFile('tokens.json');
        if (targets.config) await deleteFile('config.json');
        // ⚠️ NEVER touch anything outside the licensed app's own sandbox.
      },
      lockApp: async () => { mainWindow.loadURL('app://aegis/locked'); },
      unlockApp: async () => { mainWindow.loadURL('app://aegis/main'); },
      forceHeartbeat: async () => { /* trigger immediate heartbeat */ },
      ackCommand: async (ack) => { await aegis.ackCommand(ack); },
    });
  },
});
```

## Other platforms

| Platform | Approach |
|---|---|
| **Electron** | `npm install @aegis/license-sdk` — it's just Node. Use `safeStorage` for token storage. |
| **Tauri (JS layer)** | Same SDK from the webview. For native Rust, see `tauri-rs` example using `ed25519-dalek`. |
| **.NET (WPF/MAUI/WinForms)** | Build a thin `Aegis.LicenseClient` wrapper. Ed25519 verification via `NSec.Cryptography` (libsodium-backed). Tokens via `ProtectedData` (DPAPI). |
| **Other native (Qt/C++, Swift, etc.)** | Implement directly against the documented REST contract in `docs/ARCHITECTURE.md`. Use a mature Ed25519 library and the OS credential vault. |

## API surface

- `AegisClient` — the main client (`activate`, `heartbeat`, `deactivate`, `startDeviceAuth`, `completeDeviceAuth`, `startHeartbeat`).
- `verifyCertificate(certificate, publicKey, expectedFingerprint?)` — local signature verification.
- `signCertificate(payload, privateKey)` — server-side signing (used by the Aegis signing service; **never** ship the private key in the SDK).
- `computeFingerprint({ machineGuid?, machineId?, platformUuid?, diskSerial?, primaryNicMac?, cpuId?, biosUuid? })` — SHA-256 hardware fingerprint.
- `startDeviceFlow(apiBaseUrl, clientId, scope?)` + `pollDeviceToken(apiBaseUrl, handle)` — the OAuth 2.0 Device Authorization Grant (RFC 8628).
- `HeartbeatScheduler` — background loop with grace-window escalation.
- `handleRemoteCommand(command, host)` — executes `LOCK`/`UNLOCK`/`WIPE_LICENSE`/`FORCE_HEARTBEAT` and acks the server.
- `checkIntegrity`, `detectDebugger`, `detectClockRollback` — tamper-signal reporters feeding the risk score on the server.

## Security

- The license-signing private key NEVER ships in the SDK — it lives only inside the Aegis signing service, backed by KMS/Vault.
- The verification public key (32 bytes) is compiled into the SDK at build time.
- Raw hardware identifiers never leave the machine — only the SHA-256 fingerprint is sent to the server.
- The `WIPE_LICENSE` scope is enforced in code, not just policy: the wipe callback can ONLY ever receive a `WipeTargets` shape containing `certificate` / `tokens` / `config`. There is no `userDocuments: true` field, no `arbitraryPaths: string[]` — the type system refuses to express "wipe everything". This is defence-in-depth on top of code review.

## License

MIT — see `LICENSE`.
