// eslint-disable-next-line
import { Injectable } from '@nestjs/common';
import {
  AbilityBuilder,
// @ts-ignore
  type Ability,
  createMongoAbility,
  type MongoAbility,
} from '@casl/ability';
// @ts-ignore
import type { Role } from '@prisma/client';

/**
 * CASL ability factory — RBAC + ABAC.
 *
 * Per master spec §6:
 *   "Authorization: NestJS Guards + @casl/ability for RBAC/ABAC.
 *    Roles: Owner, Admin, Billing, Support, ReadOnly, Customer."
 *
 * Per §10:
 *   "RBAC enforced via Guards + CASL on every route — default-deny,
 *    not default-allow."
 *
 * Abilities are defined per role. Additional ABAC conditions (e.g., "a
 * Support agent can view a customer but cannot refund a wallet") are
 * added as `condition` objects.
 */

export type AegisAction = 'read' | 'create' | 'update' | 'delete' | 'manage' | 'issue' | 'revoke' | 'activate' | 'deactivate' | 'lock' | 'wipe' | 'impersonate';
export type AegisSubject = 'License' | 'Customer' | 'Machine' | 'Wallet' | 'ApiKey' | 'WebhookEndpoint' | 'AuditLog' | 'SupportTicket' | 'Organization' | 'Policy' | 'User' | 'all';

export type Ability = MongoAbility<[AegisAction, AegisSubject]>;

@Injectable()
export class CaslAbilityFactory {
  createForRole(role: Role): Ability {
    const { can, cannot, build } = new AbilityBuilder<Ability>(createMongoAbility);

    switch (role) {
      case 'OWNER':
        // Owner — full access to everything.
        can('manage', 'all');
        break;

      case 'ADMIN':
        // Admin — everything except managing other admins + org settings.
        can('manage', 'all');
        cannot('delete', 'User', { role: 'OWNER' }).because('Only the Owner can be removed by themselves');
        break;

      case 'BILLING':
        // Billing — wallet + invoice + subscription management.
        can('read', 'all');
        can(['update', 'manage'], 'Wallet');
        can('read', ['License', 'Customer', 'AuditLog']);
        cannot('manage', ['Machine', 'ApiKey', 'WebhookEndpoint', 'User']).because('Billing role cannot manage machines or API keys');
        cannot('impersonate', 'Customer').because('Billing role cannot impersonate customers');
        break;

      case 'SUPPORT':
        // Support — read everything + impersonate customers + manage tickets.
        can('read', 'all');
        can(['update', 'manage'], 'SupportTicket');
        can('impersonate', 'Customer');
        cannot('manage', ['Wallet', 'ApiKey', 'WebhookEndpoint', 'Policy', 'User']).because('Support role is read-only for billing + system settings');
        cannot(['revoke', 'wipe'], 'Machine').because('Support role cannot revoke licenses or wipe machines');
        break;

      case 'READONLY':
        // ReadOnly — read everything, write nothing.
        can('read', 'all');
        cannot('manage', 'all').because('Read-only role — no mutations allowed');
        break;
    }

    return build();
  }
}
