/**
 * Secure-storage abstraction.
 *
 * The SDK never persists the access token, refresh token, or license
 * certificate in plaintext. Each platform provides a SecureStorageBackend:
 *
 *   Electron   → safeStorage (DPAPI / Keychain / libsecret under the hood)
 *   Tauri      → secure-storage plugin (or OS-native vault)
 *   .NET       → System.Security.Cryptography.ProtectedData (DPAPI)
 *   Other      → OS-native vault (Keychain Services / Credential Manager / libsecret)
 *
 * Never roll your own encrypted-file storage for these tokens.
 */

export interface SecureStorageBackend {
  get(key: string): Promise<Uint8Array | null>;
  set(key: string, value: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
}

/**
 * Thin wrapper that handles serialization. Values are stored as bytes —
 * callers pass strings, the wrapper encodes them.
 */
export class SecureStorage {
  constructor(private backend: SecureStorageBackend) {}

  async getString(key: string): Promise<string | null> {
    const bytes = await this.backend.get(key);
    return bytes ? new TextDecoder().decode(bytes) : null;
  }

  async setString(key: string, value: string): Promise<void> {
    await this.backend.set(key, new TextEncoder().encode(value));
  }

  async delete(key: string): Promise<void> {
    await this.backend.delete(key);
  }
}

/** In-memory storage — for tests and ephemeral sessions. NEVER use in production. */
export class MemoryStorage implements SecureStorageBackend {
  private map = new Map<string, Uint8Array>();

  async get(key: string): Promise<Uint8Array | null> {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: Uint8Array): Promise<void> {
    this.map.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }
}

/**
 * Electron safeStorage adapter — wire this in from the Electron main process.
 * (Not imported here to avoid an Electron dependency in the SDK package.)
 *
 *   import { safeStorage } from 'electron';
 *   const backend: SecureStorageBackend = {
 *     async get(key) {
 *       const buf = /* read from disk *\/;
 *       return buf && safeStorage.isEncryptionAvailable() ? safeStorage.decrypt(buf) : null;
 *     },
 *     async set(key, value) {
 *       if (!safeStorage.isEncryptionAvailable()) throw new Error('safeStorage unavailable');
 *       const encrypted = safeStorage.encrypt(value);
 *       /* write to disk *\/;
 *     },
 *     async delete(key) { /* unlink *\/ },
 *   };
 */
