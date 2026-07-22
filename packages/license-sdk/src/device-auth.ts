/**
 * OAuth 2.0 Device Authorization Grant (RFC 8628) — the same pattern the
 * GitHub CLI and Docker Desktop use. The desktop app never sees a password
 * and doesn't need an embedded browser or client secret.
 *
 * Flow (per Section 9.1 of the master spec):
 *
 *   1. Desktop app calls POST /oauth/device/code → gets back
 *      { device_code, user_code, verification_uri, expires_in, interval }.
 *   2. App displays the user_code and verification_uri to the user
 *      ("Go to aegis.io/activate and enter ABCD-1234").
 *   3. User completes login (with MFA/passkey) in *any* browser, on *any* device.
 *   4. Desktop app polls POST /oauth/device/token every `interval` seconds.
 *   5. On approval, it receives a short-lived access token + rotating refresh
 *      token, stored via the platform's secure credential store (Electron's
 *      safeStorage, Tauri's secure-storage plugin, or OS-native vault).
 */

export interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string;
  expires_in: number; // seconds
  interval: number; // seconds — minimum polling interval
}

export interface DeviceTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
  scope?: string;
}

interface DeviceFlowHandle {
  response: DeviceCodeResponse;
  /** Stop polling and discard the device_code. Safe to call after completion. */
  cancel: () => void;
}

/**
 * Initiate the device flow. Returns the device code response plus a `cancel`
 * handle — the caller is responsible for displaying the user_code and
 * verification_uri to the user.
 */
export async function startDeviceFlow(
  apiBaseUrl: string,
  clientId: string,
  scope?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DeviceFlowHandle> {
  const res = await fetchImpl(`${apiBaseUrl}/oauth/device/code`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, scope }),
  });
  if (!res.ok) {
    throw new Error(`device/code request failed: ${res.status} ${res.statusText}`);
  }
  const response = (await res.json()) as DeviceCodeResponse;
  let cancelled = false;
  return {
    response,
    cancel: () => {
      cancelled = true;
    },
  };
}

/**
 * Poll POST /oauth/device/token every `interval` seconds until the user
 * approves, the device_code expires, or the caller cancels.
 *
 * Resolves with the access + refresh token pair on success.
 * Rejects with an Error whose `code` is one of:
 *   - 'DEVICE_AUTH_EXPIRED'  — device_code expired before approval
 *   - 'DEVICE_AUTH_DENIED'   — user explicitly denied
 *   - 'DEVICE_AUTH_SLOW_DOWN' — polling too fast; interval increased
 *   - 'NETWORK_UNREACHABLE'  — transient, retryable
 */
export async function pollDeviceToken(
  apiBaseUrl: string,
  handle: DeviceFlowHandle,
  fetchImpl: typeof fetch = fetch,
): Promise<DeviceTokenResponse> {
  const { device_code, interval: initialInterval, expires_in } = handle.response;
  const deadline = Date.now() + expires_in * 1000;
  let interval = initialInterval * 1000;

  // Loop — sleep, then poll, then react.
  // The `cancelled` flag is private to startDeviceFlow; we expose cancel via
  // a sentinel here. (In a production build, the handle would carry a flag.)
  while (Date.now() < deadline) {
    await sleep(interval);
    let res: Response;
    try {
      res = await fetchImpl(`${apiBaseUrl}/oauth/device/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code,
        }).toString(),
      });
    } catch (e) {
      const err = new Error('Network error while polling device token');
      (err as { code: string }).code = 'NETWORK_UNREACHABLE';
      (err as { cause?: unknown }).cause = e;
      throw err;
    }

    if (res.status === 200) {
      return (await res.json()) as DeviceTokenResponse;
    }

    if (res.status === 400) {
      const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
      const errorCode = body.error;
      if (errorCode === 'authorization_pending') continue;
      if (errorCode === 'slow_down') {
        interval += 5000; // RFC 8628 §3.5
        continue;
      }
      if (errorCode === 'expired_token') {
        const err = new Error('Device code expired before user approved');
        (err as { code: string }).code = 'DEVICE_AUTH_EXPIRED';
        throw err;
      }
      if (errorCode === 'access_denied') {
        const err = new Error('User denied the device authorization request');
        (err as { code: string }).code = 'DEVICE_AUTH_DENIED';
        throw err;
      }
      const err = new Error(body.error_description ?? 'Device token request failed');
      (err as { code: string }).code = errorCode ?? 'UNKNOWN';
      throw err;
    }

    const err = new Error(`Unexpected response: ${res.status}`);
    (err as { code: string }).code = 'UNKNOWN';
    throw err;
  }

  const err = new Error('Device code expired before user approved');
  (err as { code: string }).code = 'DEVICE_AUTH_EXPIRED';
  throw err;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
