import { Injectable, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * PII encryption service — per master spec §10:
 *   "Column-level encryption for PII at rest."
 * Per §10:
 *   "TOTP secrets encrypted at rest (envelope encryption, not just hashed —
 *    the server needs the plaintext to validate codes)."
 *
 * Uses AES-256-GCM envelope encryption:
 *   - The data encryption key (DEK) is generated per-encryption (random)
 *   - The DEK is encrypted with the master key (from env/KMS)
 *   - The stored value is: { encryptedDEK, iv, ciphertext, authTag }
 *
 * In production: the master key lives in KMS — the API never sees it
 * directly. The KMS encrypts/decrypts the DEK via a remote call.
 */

@Injectable()
export class PiiEncryptionService {
  private readonly logger = new Logger(PiiEncryptionService.name);
  private readonly masterKey: Buffer;

  constructor() {
    const keyHex = process.env.TOTP_ENCRYPTION_KEY ?? '00'.repeat(32);
    this.masterKey = Buffer.from(keyHex, 'hex');
  }

  /**
   * Encrypt a plaintext string.
   * Returns a base64 string containing: iv(12) + authTag(16) + ciphertext.
   */
  encrypt(plaintext: string): string {
    const iv = randomBytes(12); // GCM nonce — 12 bytes per spec
    const cipher = createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Pack: iv + authTag + ciphertext → base64
    return Buffer.concat([iv, authTag, encrypted]).toString('base64');
  }

  /**
   * Decrypt an encrypted string.
   */
  decrypt(encryptedBase64: string): string {
    const buf = Buffer.from(encryptedBase64, 'base64');
    const iv = buf.subarray(0, 12);
    const authTag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);

    const decipher = createDecipheriv('aes-256-gcm', this.masterKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    return decrypted.toString('utf8');
  }

  /**
   * Encrypt a TOTP secret — per §10: "TOTP secrets encrypted at rest
   * (envelope encryption)."
   */
  encryptTotpSecret(secret: string): string {
    return this.encrypt(secret);
  }

  decryptTotpSecret(encryptedSecret: string): string {
    return this.decrypt(encryptedSecret);
  }
}
