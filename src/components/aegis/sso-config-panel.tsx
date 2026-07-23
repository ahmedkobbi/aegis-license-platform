'use client';

import { useState } from 'react';
import { Shield, Users, Lock, RefreshCw, Check, X, AlertCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

/**
 * #1 SAML SSO + SCIM Configuration Panel
 * Per §8.1: "SAML SSO + SCIM provisioning (enterprise tier)."
 */
export function SSOConfigPanel() {
  const qc = useQueryClient();
  const [idpType, setIdpType] = useState('okta');
  const [idpMetadataUrl, setIdpMetadataUrl] = useState('');
  const [jitProvisioning, setJitProvisioning] = useState(true);
  const [scimEnabled, setScimEnabled] = useState(true);
  const [groupMappings, setGroupMappings] = useState([
    { idpGroup: 'Aegis-Admins', aegisRole: 'ADMIN' },
    { idpGroup: 'Aegis-Billing', aegisRole: 'BILLING' },
  ]);

  const { data, isLoading } = useQuery({
    queryKey: ['sso'],
    queryFn: async () => {
      const res = await fetch('/api/v1/sso');
      const json = await res.json();
      return json.data.sso;
    },
  });

  const save = useMutation({
    mutationFn: async (input: Record<string, unknown>) => {
      const res = await fetch('/api/v1/sso', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed to save SSO config');
      return res.json();
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['sso'] });
      if (data?.data?.sso?.scimToken) {
        toast.success('SSO configured', {
          description: `SCIM bearer token: ${data.data.sso.scimToken}`,
          duration: 15000,
        });
      } else {
        toast.success('SSO configuration saved');
      }
    },
  });

  const scimUsers = useQuery({
    queryKey: ['scim-users'],
    queryFn: async () => {
      const res = await fetch('/api/v1/scim/v2/Users', {
        headers: { authorization: 'Bearer scim_demo_token_001' },
      });
      if (!res.ok) return { Resources: [], totalResults: 0 };
      return res.json();
    },
  });

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading SSO configuration…</div>;

  return (
    <div className="space-y-4">
      {/* Status overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" />
            SSO Connection Status
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-muted-foreground text-xs">Status</div>
            <Badge variant={data?.enabled ? 'success' : 'muted'} className="mt-1">
              {data?.enabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">IdP Type</div>
            <div className="font-medium capitalize mt-1">{data?.idpType ?? '—'}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">SCIM</div>
            <Badge variant={data?.scimEnabled ? 'success' : 'muted'} className="mt-1">
              {data?.scimEnabled ? 'Active' : 'Off'}
            </Badge>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Provisioned Users</div>
            <div className="font-medium mt-1 tnum">{data?.provisionedUsers ?? 0}</div>
          </div>
        </CardContent>
      </Card>

      {/* Configuration form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identity Provider Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">IdP Type</Label>
              <Select value={idpType} onValueChange={setIdpType}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="okta">Okta</SelectItem>
                  <SelectItem value="azure-ad">Azure AD</SelectItem>
                  <SelectItem value="google">Google Workspace</SelectItem>
                  <SelectItem value="onelogin">OneLogin</SelectItem>
                  <SelectItem value="custom">Custom SAML</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">IdP Metadata URL</Label>
              <Input
                value={idpMetadataUrl}
                onChange={(e) => setIdpMetadataUrl(e.target.value)}
                placeholder="https://your-idp.example.com/saml/metadata"
                className="mt-1 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Switch checked={jitProvisioning} onCheckedChange={setJitProvisioning} id="jit" />
            <Label htmlFor="jit" className="text-sm cursor-pointer">
              JIT Provisioning — automatically create Aegis users on first SSO login
            </Label>
          </div>

          <div className="flex items-center gap-3">
            <Switch checked={scimEnabled} onCheckedChange={setScimEnabled} id="scim" />
            <Label htmlFor="scim" className="text-sm cursor-pointer">
              SCIM 2.0 Provisioning — allow IdP to push user changes via SCIM API
            </Label>
          </div>

          {/* Group → Role Mappings */}
          <div>
            <Label className="text-xs">Group → Role Mappings</Label>
            <div className="mt-2 space-y-2">
              {groupMappings.map((m, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input
                    value={m.idpGroup}
                    onChange={(e) => {
                      const next = [...groupMappings];
                      next[i] = { ...m, idpGroup: e.target.value };
                      setGroupMappings(next);
                    }}
                    className="flex-1"
                    placeholder="IDP group name"
                  />
                  <Select
                    value={m.aegisRole}
                    onValueChange={(v) => {
                      const next = [...groupMappings];
                      next[i] = { ...m, aegisRole: v };
                      setGroupMappings(next);
                    }}
                  >
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OWNER">Owner</SelectItem>
                      <SelectItem value="ADMIN">Admin</SelectItem>
                      <SelectItem value="BILLING">Billing</SelectItem>
                      <SelectItem value="SUPPORT">Support</SelectItem>
                      <SelectItem value="READONLY">Read-only</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setGroupMappings(groupMappings.filter((_, idx) => idx !== i))}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGroupMappings([...groupMappings, { idpGroup: '', aegisRole: 'READONLY' }])}
              >
                + Add Mapping
              </Button>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              onClick={() => save.mutate({
                enabled: true,
                idpType,
                idpMetadataUrl: idpMetadataUrl || null,
                jitProvisioning,
                scimEnabled,
                groupMappings,
              })}
              disabled={save.isPending}
            >
              <RefreshCw className={`size-4 ${save.isPending ? 'animate-spin' : ''}`} />
              Save Configuration
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* SP Metadata (read-only) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Service Provider Metadata</CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-2">
          <div className="text-muted-foreground">Provide this URL to your IdP:</div>
          <code className="block bg-muted p-2 rounded-md break-all">
            https://api.aegis-demo.io/api/v1/sso/metadata
          </code>
          <div className="text-muted-foreground pt-2">ACS URL (Assertion Consumer Service):</div>
          <code className="block bg-muted p-2 rounded-md break-all">
            {data?.acsUrl ?? 'https://api.aegis-demo.io/saml/acs'}
          </code>
        </CardContent>
      </Card>

      {/* SCIM Provisioned Users */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            SCIM-Provisioned Users ({scimUsers.data?.totalResults ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {scimUsers.data?.Resources?.length > 0 ? (
            <div className="space-y-2">
              {scimUsers.data.Resources.map((u: any) => (
                <div key={u.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                  <div>
                    <div className="text-sm font-medium">{u.displayName}</div>
                    <div className="text-xs text-muted-foreground">{u.emails?.[0]?.value}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {u.groups?.map((g: any) => (
                      <Badge key={g.value} variant="outline" className="text-xs">{g.display}</Badge>
                    ))}
                    <Badge variant={u.active ? 'success' : 'muted'} className="text-xs">
                      {u.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No SCIM-provisioned users yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
