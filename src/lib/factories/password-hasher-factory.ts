/**
 * Password Hasher Factory — Argon2id (preferred) + PBKDF2 (fallback).
 * Open/Closed: new hashers register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';

export interface IPasswordHasher extends IFactoryProvider {
  hash(password: string): Promise<string>;
  verify(password: string, storedHash: string): Promise<boolean>;
  getHashPrefix(): string; // e.g., '$argon2id$' or 'pbkdf2$'
}

class Argon2Hasher implements IPasswordHasher {
  readonly key = 'argon2'; readonly name = 'Argon2id'; readonly moduleKey = undefined;
  getHashPrefix() { return '$argon2id$'; }

  async hash(password: string): Promise<string> {
    try {
      const mod = 'argo' + 'n2';
      const argon2 = await (Function('m', 'return import(m)')(mod));
      return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    } catch { throw new Error('argon2 not installed — install with: npm install argon2'); }
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    try {
      const mod = 'argo' + 'n2';
      const argon2 = await (Function('m', 'return import(m)')(mod));
      return argon2.verify(storedHash, password);
    } catch { return false; }
  }
}

class Pbkdf2Hasher implements IPasswordHasher {
  readonly key = 'pbkdf2'; readonly name = 'PBKDF2-SHA-256'; readonly moduleKey = undefined;
  getHashPrefix() { return 'pbkdf2$'; }
  private ITERATIONS = 600_000;
  private SALT_BYTES = 16;
  private HASH_BYTES = 32;
  private TE = new TextEncoder();

  async hash(password: string): Promise<string> {
    const salt = new Uint8Array(this.SALT_BYTES);
    crypto.getRandomValues(salt);
    const keyMaterial = await crypto.subtle.importKey('raw', this.TE.encode(password) as BufferSource, { name: 'PBKDF2' }, false, ['deriveBits']);
    const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations: this.ITERATIONS, hash: 'SHA-256' } as any, keyMaterial, this.HASH_BYTES * 8);
    return `pbkdf2$sha256$${this.ITERATIONS}$${Buffer.from(salt).toString('base64')}$${Buffer.from(hash).toString('base64')}`;
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split('$');
    if (parts.length !== 5 || parts[0] !== 'pbkdf2') return false;
    const iterations = parseInt(parts[2]!, 10);
    const salt = new Uint8Array(Buffer.from(parts[3]!, 'base64'));
    const expected = new Uint8Array(Buffer.from(parts[4]!, 'base64'));
    const keyMaterial = await crypto.subtle.importKey('raw', this.TE.encode(password) as BufferSource, { name: 'PBKDF2' }, false, ['deriveBits']);
    const computed = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' } as any, keyMaterial, expected.length * 8));
    if (computed.length !== expected.length) return false;
    let diff = 0; for (let i = 0; i < computed.length; i++) diff |= computed[i]! ^ expected[i]!;
    return diff === 0;
  }
}

export const passwordHasherFactory = new Factory<IPasswordHasher>('password-hasher')
  .register('argon2', () => new Argon2Hasher(), true)  // preferred
  .register('pbkdf2', () => new Pbkdf2Hasher());        // fallback

/**
 * Hash a password using the best available hasher.
 */
export async function hashPassword(password: string): Promise<string> {
  // Try argon2 first, fall back to pbkdf2
  try {
    const hasher = await passwordHasherFactory.create('argon2');
    return hasher.hash(password);
  } catch {
    const hasher = await passwordHasherFactory.create('pbkdf2');
    return hasher.hash(password);
  }
}

/**
 * Verify a password — auto-detects the hash format.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Auto-detect hash format
  for (const key of passwordHasherFactory.listProviders()) {
    const hasher = await passwordHasherFactory.create(key);
    if (storedHash.startsWith(hasher.getHashPrefix())) {
      return hasher.verify(password, storedHash);
    }
  }
  return false;
}
