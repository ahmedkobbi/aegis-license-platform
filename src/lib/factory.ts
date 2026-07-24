/**
 * ═══════════════════════════════════════════════════════════════════════
 * FACTORY PATTERN INFRASTRUCTURE
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Generic registry-based factory — Open/Closed Principle compliant.
 * New providers can be registered without modifying the factory itself.
 *
 * Usage:
 *   const factory = new Factory<IEmailProvider>('email');
 *   factory.register('resend', () => new ResendProvider());
 *   const provider = factory.create('resend');
 *
 * The factory also integrates with FeatureModule — if a module is
 * disabled, the factory throws ModuleDisabledError instead of creating
 * the provider.
 */

import { db } from './db';

export class ModuleDisabledError extends Error {
  constructor(moduleKey: string) {
    super(`Module '${moduleKey}' is disabled. Activate it in the admin panel.`);
    this.name = 'ModuleDisabledError';
  }
}

export class ProviderNotFoundError extends Error {
  constructor(factoryName: string, providerKey: string) {
    super(`Provider '${providerKey}' not registered in factory '${factoryName}'`);
    this.name = 'ProviderNotFoundError';
  }
}

export interface IFactoryProvider {
  readonly key: string;
  readonly name: string;
  readonly moduleKey?: string; // if set, factory checks FeatureModule.enabled
}

/**
 * Generic registry-based factory.
 *
 * Type-safe: T must implement IFactoryProvider.
 * Open/Closed: new providers are added via register(), not by editing switch statements.
 * Testable: providers can be mocked by registering test implementations.
 */
export class Factory<T extends IFactoryProvider> {
  private registry = new Map<string, () => T>();
  private defaultKey: string | null = null;
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  /**
   * Register a provider creator function.
   * The factory will call this function lazily (only when create() is called).
   */
  register(key: string, creator: () => T, isDefault = false): this {
    this.registry.set(key, creator);
    if (isDefault) this.defaultKey = key;
    return this;
  }

  /**
   * Create a provider instance by key.
   * If the provider has a moduleKey, checks FeatureModule.enabled first.
   */
  async create(key: string): Promise<T> {
    const creator = this.registry.get(key);
    if (!creator) {
      throw new ProviderNotFoundError(this.name, key);
    }

    const instance = creator();

    // Check if the module is enabled (if moduleKey is set)
    if (instance.moduleKey) {
      const enabled = await this.isModuleEnabled(instance.moduleKey);
      if (!enabled) {
        throw new ModuleDisabledError(instance.moduleKey);
      }
    }

    return instance;
  }

  /**
   * Create the default provider.
   */
  async createDefault(): Promise<T> {
    if (!this.defaultKey) {
      throw new Error(`No default provider registered for factory '${this.name}'`);
    }
    return this.create(this.defaultKey);
  }

  /**
   * Create the best available provider based on environment configuration.
   * Tries providers in priority order, returns the first that's available.
   */
  async createBestAvailable(preferredOrder: string[]): Promise<T> {
    for (const key of preferredOrder) {
      const creator = this.registry.get(key);
      if (!creator) continue;

      const instance = creator();
      if (instance.moduleKey) {
        const enabled = await this.isModuleEnabled(instance.moduleKey);
        if (!enabled) continue;
      }
      return instance;
    }
    throw new Error(`No available provider for factory '${this.name}' (tried: ${preferredOrder.join(', ')})`);
  }

  /**
   * List all registered provider keys.
   */
  listProviders(): string[] {
    return Array.from(this.registry.keys());
  }

  /**
   * Check if a provider is registered.
   */
  hasProvider(key: string): boolean {
    return this.registry.has(key);
  }

  /**
   * Check if a module is enabled in the FeatureModule table.
   */
  private async isModuleEnabled(moduleKey: string): Promise<boolean> {
    try {
      const module = await db.featureModule.findUnique({
        where: {
          organizationId_key: {
            organizationId: 'org_aegis_demo',
            key: moduleKey,
          },
        },
        select: { enabled: true },
      });
      // If module not in DB, default to enabled (don't block if not yet seeded)
      return module?.enabled ?? true;
    } catch {
      // DB not available — don't block
      return true;
    }
  }
}
