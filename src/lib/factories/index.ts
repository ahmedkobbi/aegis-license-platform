/**
 * Factory Pattern — barrel export.
 *
 * All factories in the system. Each factory follows the Open/Closed Principle:
 * new providers are registered via factory.register() without editing existing code.
 *
 * Factories:
 *   - emailFactory:        Resend / AWS SES / Console
 *   - sdkFactory:          TypeScript / Python / Go / Rust / Java / C#
 *   - blockchainFactory:   Polygon / Ethereum / Base / Arbitrum
 *   - rateLimiterFactory:  Redis (distributed) / Memory (single-instance)
 *   - passwordHasherFactory: Argon2id / PBKDF2-SHA-256
 *   - eventHandlerFactory: One handler per webhook event type
 *
 * All factories integrate with FeatureModule — if a module is disabled,
 * the factory throws ModuleDisabledError instead of creating the provider.
 */

export { Factory, ModuleDisabledError, ProviderNotFoundError } from '../factory';
export type { IFactoryProvider } from '../factory';

export { emailFactory, sendEmail } from './email-factory';
export type { IEmailProvider, EmailParams } from './email-factory';

export { sdkFactory } from './sdk-factory';
export type { ISdkGenerator, SdkConfig } from './sdk-factory';

export { blockchainFactory } from './blockchain-factory';
export type { IBlockchainAdapter, MintParams, MintResult, TransferParams, TransferResult } from './blockchain-factory';

export { rateLimiterFactory, checkRateLimit } from './rate-limiter-factory';
export type { IRateLimiter, RateLimitConfig, RateLimitResult } from './rate-limiter-factory';

export { passwordHasherFactory, hashPassword, verifyPassword } from './password-hasher-factory';
export type { IPasswordHasher } from './password-hasher-factory';

export { eventHandlerFactory, processWebhookEvent } from './event-handler-factory';
export type { IEventHandler, WebhookEvent } from './event-handler-factory';
