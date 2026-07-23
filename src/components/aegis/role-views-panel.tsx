'use client';

import { useState } from 'react';
import { Users, Shield, Eye, Code, Wallet, LifeBuoy, Crown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

const ROLE_ICON: Record<string, any> = {
  OWNER: Crown,
  ADMIN: Shield,
  BILLING: Wallet,
  SUPPORT: LifeBuoy,
  READONLY: Eye,
  DEVELOPER: Code,
};

const ROLE_COLOR: Record<string, string> = {
  OWNER: 'text-purple-500',
  ADMIN: 'text-blue-500',
  BILLING: 'text-green-500',
  SUPPORT: 'text-orange-500',
  READONLY: 'text-muted-foreground',
  DEVELOPER: 'text-cyan-500',
};

/**
 * #3 Role-Based Dashboard Views
 * Per §8.1: "Each role sees a tailored layout + navigation."
 *
 * Shows 6 role cards. Clicking one previews what that role would see
 * (navigation items + landing view + mutation permissions).
 */
export function RoleViewsPanel() {
  const [selectedRole, setSelectedRole] = useState('OWNER');

  const { data, isLoading } = useQuery({
    queryKey: ['rbac-views', selectedRole],
    queryFn: async () => {
      const res = await fetch(`/api/v1/rbac/views?role=${selectedRole}`);
      const json = await res.json();
      return json.data;
    },
  });

  const roles = ['OWNER', 'ADMIN', 'BILLING', 'SUPPORT', 'READONLY', 'DEVELOPER'];

  return (
    <div className="space-y-4">
      {/* Role picker */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {roles.map((role) => {
          const Icon = ROLE_ICON[role] ?? Users;
          const isSelected = selectedRole === role;
          return (
            <button
              key={role}
              onClick={() => setSelectedRole(role)}
              className={`p-4 rounded-2xl border text-left transition-all ${
                isSelected
                  ? 'border-[var(--primary)] bg-[var(--accent)]/40 shadow-sm'
                  : 'border-[var(--border)] hover:border-[var(--primary)]/50 hover:bg-[var(--accent)]/20'
              }`}
            >
              <Icon className={`size-5 mb-2 ${ROLE_COLOR[role]}`} />
              <div className="font-medium">{role}</div>
              <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {role === 'OWNER' && 'Full access. Can configure org + billing + security.'}
                {role === 'ADMIN' && 'Operational admin. Licenses, machines, support. No org billing.'}
                {role === 'BILLING' && 'Wallet, transactions, dunning, invoices, coupons.'}
                {role === 'SUPPORT' && 'Customer impersonation, ticket inbox, license extensions.'}
                {role === 'READONLY' && 'Read-only dashboards + audit. Cannot mutate.'}
                {role === 'DEVELOPER' && 'SDK builds, API keys, webhooks. No customer PII.'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected role details */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                {(() => {
                  const Icon = ROLE_ICON[data.role] ?? Users;
                  return <Icon className={`size-4 ${ROLE_COLOR[data.role]}`} />;
                })()}
                {data.role} Dashboard Preview
              </span>
              <Badge variant={data.canMutate ? 'success' : 'muted'}>
                {data.canMutate ? 'Can mutate' : 'Read-only'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{data.description}</p>

            <div>
              <div className="text-xs font-medium text-muted-foreground mb-2">Navigation Items ({data.nav.length})</div>
              <div className="flex flex-wrap gap-1">
                {data.nav.map((item: string) => (
                  <Badge key={item} variant="outline" className="text-xs capitalize">{item}</Badge>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-muted-foreground mb-2">Default Landing View</div>
              <Badge variant="success" className="capitalize">{data.landing}</Badge>
            </div>

            <div className="pt-3 border-t flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast.info(`Switched to ${data.role} view`, { description: `Landing: ${data.landing}` })}
              >
                Preview as {data.role}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toast.info('CASL RBAC enforced', { description: 'All API routes check role + scope server-side' })}
              >
                View permission matrix
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
