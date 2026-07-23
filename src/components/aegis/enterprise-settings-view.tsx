'use client';

import { useState } from 'react';
import { Shield, Users, DollarSign, Ticket, Lock, Brain, Code, Search, Coins, FileCheck, Handshake, GitBranch, Activity, Clock } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SSOConfigPanel } from './sso-config-panel';
import { RoleViewsPanel } from './role-views-panel';
import { PricingPanel } from './pricing-panel';
import { CouponsPanel } from './coupons-panel';
import { CertPinsPanel } from './cert-pins-panel';
import { ZtnaPanel } from './ztna-panel';
import { AutoResponderPanel } from './auto-responder-panel';
import { SdkGeneratorPanel } from './sdk-generator-panel';
import { WebhookSimulatorPanel } from './webhook-simulator-panel';
import { NlqInterface } from './nlq-interface';
import { DarkWebPanel, NftPanel, CompliancePanel, PartnersPanel, LifecycleRulesPanel, SdkTelemetryPanel, WebhookTimelinePanel } from './new-features-panels';

type Tab = 'sso' | 'rbac' | 'pricing' | 'coupons' | 'tamper' | 'ztna' | 'sdk' | 'webhook-sim' | 'nlq' | 'ai-support' | 'darkweb' | 'nft' | 'compliance' | 'partners' | 'lifecycle' | 'telemetry' | 'webhook-timeline';

export function EnterpriseSettingsView() {
  const [tab, setTab] = useState<Tab>('sso');

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
      <TabsList className="bg-[var(--surface)] p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
        <TabsTrigger value="sso" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Shield className="size-4" /> SSO/SCIM</TabsTrigger>
        <TabsTrigger value="rbac" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Users className="size-4" /> Role Views</TabsTrigger>
        <TabsTrigger value="pricing" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><DollarSign className="size-4" /> Usage Pricing</TabsTrigger>
        <TabsTrigger value="coupons" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Ticket className="size-4" /> Coupons</TabsTrigger>
        <TabsTrigger value="tamper" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Lock className="size-4" /> Tamper Sealing</TabsTrigger>
        <TabsTrigger value="ztna" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Shield className="size-4" /> ZTNA</TabsTrigger>
        <TabsTrigger value="sdk" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Code className="size-4" /> SDK Gen</TabsTrigger>
        <TabsTrigger value="webhook-sim" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Brain className="size-4" /> Webhook Sim</TabsTrigger>
        <TabsTrigger value="nlq" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Brain className="size-4" /> NLQ</TabsTrigger>
        <TabsTrigger value="ai-support" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Brain className="size-4" /> AI Support</TabsTrigger>
        <TabsTrigger value="darkweb" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Search className="size-4" /> Dark Web</TabsTrigger>
        <TabsTrigger value="nft" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Coins className="size-4" /> NFT Minting</TabsTrigger>
        <TabsTrigger value="compliance" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><FileCheck className="size-4" /> Compliance</TabsTrigger>
        <TabsTrigger value="partners" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Handshake className="size-4" /> Partners</TabsTrigger>
        <TabsTrigger value="lifecycle" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><GitBranch className="size-4" /> Lifecycle Rules</TabsTrigger>
        <TabsTrigger value="telemetry" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Activity className="size-4" /> SDK Telemetry</TabsTrigger>
        <TabsTrigger value="webhook-timeline" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]"><Clock className="size-4" /> Webhook Timeline</TabsTrigger>
      </TabsList>

      <TabsContent value="sso" className="mt-4"><SSOConfigPanel /></TabsContent>
      <TabsContent value="rbac" className="mt-4"><RoleViewsPanel /></TabsContent>
      <TabsContent value="pricing" className="mt-4"><PricingPanel /></TabsContent>
      <TabsContent value="coupons" className="mt-4"><CouponsPanel /></TabsContent>
      <TabsContent value="tamper" className="mt-4"><CertPinsPanel /></TabsContent>
      <TabsContent value="ztna" className="mt-4"><ZtnaPanel /></TabsContent>
      <TabsContent value="sdk" className="mt-4"><SdkGeneratorPanel /></TabsContent>
      <TabsContent value="webhook-sim" className="mt-4"><WebhookSimulatorPanel /></TabsContent>
      <TabsContent value="nlq" className="mt-4"><NlqInterface /></TabsContent>
      <TabsContent value="ai-support" className="mt-4"><AutoResponderPanel /></TabsContent>
      <TabsContent value="darkweb" className="mt-4"><DarkWebPanel /></TabsContent>
      <TabsContent value="nft" className="mt-4"><NftPanel /></TabsContent>
      <TabsContent value="compliance" className="mt-4"><CompliancePanel /></TabsContent>
      <TabsContent value="partners" className="mt-4"><PartnersPanel /></TabsContent>
      <TabsContent value="lifecycle" className="mt-4"><LifecycleRulesPanel /></TabsContent>
      <TabsContent value="telemetry" className="mt-4"><SdkTelemetryPanel /></TabsContent>
      <TabsContent value="webhook-timeline" className="mt-4"><WebhookTimelinePanel /></TabsContent>
    </Tabs>
  );
}
