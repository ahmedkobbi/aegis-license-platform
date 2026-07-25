/**
 * GraphQL Schema — Aegis License Platform.
 *
 * Hybrid REST + GraphQL architecture:
 *   - GraphQL: READ queries (dashboard data, nested relationships)
 *   - REST: WRITE mutations (CSRF, idempotency, SDK, webhooks, SCIM)
 */

export const typeDefs = `
  scalar DateTime
  scalar JSON

  type Organization {
    id: ID!; name: String!; slug: String!; plan: String!; createdAt: DateTime!
  }
  type User {
    id: ID!; email: String!; role: String!; mfaEnabled: Boolean!; locale: String!; createdAt: DateTime!
  }
  type Customer {
    id: ID!; email: String!; name: String; plan: String!; locale: String!; country: String; countryFlag: String
    walletBalanceCents: Int!; createdAt: DateTime!
    licenses: [License!]!; walletTransactions: [WalletTransaction!]!; supportTickets: [SupportTicket!]!
    licenseCount: Int!; activeLicenseCount: Int!; healthScore: Int
  }
  type Product {
    id: ID!; name: String!; slug: String!; policies: [Policy!]!; licenseCount: Int!
  }
  type Policy {
    id: ID!; productId: ID!; name: String!; type: String!; durationDays: Int; maxActivations: Int!
    gracePeriodDays: Int!; heartbeatHours: Int!; entitlements: JSON!
    product: Product; licenses: [License!]!
  }
  type License {
    id: ID!; key: String!; productId: ID!; policyId: ID!; customerId: ID!; status: String!
    issuedAt: DateTime!; expiresAt: DateTime; entitlements: JSON!; certificate: String; machineCount: Int!
    createdAt: DateTime!
    customer: Customer; product: Product; policy: Policy; machines: [Machine!]!; auditLogs: [AuditLog!]!
  }
  type Machine {
    id: ID!; licenseId: ID!; fingerprint: String!; name: String; os: String; appVersion: String
    country: String; countryFlag: String; activatedAt: DateTime!; lastSeenAt: DateTime!
    deactivatedAt: DateTime; lockState: String!
    license: License; tamperSignals: [TamperSignal!]!; commands: [DeviceCommand!]!
  }
  type DeviceCommand {
    id: ID!; machineId: ID!; type: String!; reason: String!; issuedBy: String
    requiresDualControl: Boolean!; issuedAt: DateTime!; acknowledgedAt: DateTime; status: String!
  }
  type TamperSignal {
    id: ID!; machineId: ID!; signalType: String!; riskScore: Int!; metadata: JSON; createdAt: DateTime!
    machine: Machine
  }
  type WalletTransaction {
    id: ID!; customerId: ID!; type: String!; amountCents: Int!; currency: String!; provider: String!
    providerRef: String; status: String!; metadata: JSON; createdAt: DateTime!
    customer: Customer
  }
  type SupportTicket {
    id: ID!; customerId: ID!; subject: String!; status: String!; priority: String!
    messages: JSON!; createdAt: DateTime!; updatedAt: DateTime!
    customer: Customer
  }
  type AuditLog {
    id: ID!; actorId: String; actor: String!; action: String!; targetType: String!; targetId: String!
    targetLabel: String; ip: String; metadata: JSON; createdAt: DateTime!
  }
  type FeatureModule {
    id: ID!; key: String!; name: String!; description: String!; category: String!; icon: String!
    enabled: Boolean!; healthStatus: String!; healthMessage: String
    requiredEnvVars: [String!]!; missingEnvVars: [String!]!; dependencies: [String!]!
    envReady: Boolean!; lastCheckedAt: DateTime
  }
  type OverviewKPIs { activeLicenses: Int!; mrr: Int!; machines: Int!; walletBalance: Int! }
  type ChartPoint { date: String!; count: Int; mrr: Int }
  type GeoDataPoint { country: String!; flag: String!; count: Int! }
  type OverviewData {
    kpis: OverviewKPIs!; mrrSeries: [ChartPoint!]!; activationSeries: [ChartPoint!]!
    geoData: [GeoDataPoint!]!; tamperSeries: [ChartPoint!]!; recentAudit: [AuditLog!]!
  }
  type RevenueSummary {
    currentMrrCents: Int!; prevMrrCents: Int!; mrrGrowthPct: Float!; arrCents: Int!
    activeCustomers: Int!; newCustomersThisMonth: Int!; nrrPct: Float!
  }
  type WaterfallEntry {
    month: String!; startingMrrCents: Int!; newMrrCents: Int!; expansionMrrCents: Int!
    contractionMrrCents: Int!; churnedMrrCents: Int!; endingMrrCents: Int!
  }
  type CohortMonth { month: String!; retained: Int!; revenueCents: Int! }
  type CohortEntry { cohortMonth: String!; cohortSize: Int!; months: [CohortMonth!]! }
  type SegmentEntry { label: String!; customers: Int!; mrrCents: Int!; sharePct: Float! }
  type RevenueIntelligence {
    summary: RevenueSummary!; waterfall: [WaterfallEntry!]!; cohorts: [CohortEntry!]!; segments: [SegmentEntry!]!
  }
  type WafStats { trackedIps: Int!; bannedIps: Int!; patterns: Int! }
  type CircuitBreakerState { state: String!; failures: Int!; successes: Int! }
  type SecurityStatus { waf: WafStats!; circuitBreakers: JSON!; payments: JSON!; process: JSON! }
  type PageInfo { page: Int!; pageSize: Int!; total: Int!; totalPages: Int!; hasNext: Boolean!; hasPrev: Boolean! }
  type LicensePage { items: [License!]!; pageInfo: PageInfo! }
  type CustomerPage { items: [Customer!]!; pageInfo: PageInfo! }
  type MachinePage { items: [Machine!]!; pageInfo: PageInfo! }
  type AuditLogPage { items: [AuditLog!]!; pageInfo: PageInfo! }
  input LicenseFilter { status: String; policyId: String; productId: String; customerId: String; q: String }
  input MachineFilter { lockState: String; licenseId: String; q: String }
  input AuditFilter { actor: String; action: String; targetType: String; targetId: String; q: String; from: DateTime; to: DateTime }
  input PaginationInput { page: Int = 1; limit: Int = 20 }

  type Query {
    organization: Organization!
    me: User!
    customer(id: ID!): Customer
    license(id: ID): License
    licenseByKey(key: String!): License
    machine(id: ID!): Machine
    product(id: ID!): Product
    policy(id: ID!): Policy
    auditLog(id: ID!): AuditLog
    supportTicket(id: ID!): SupportTicket
    featureModule(key: String!): FeatureModule
    licenses(filter: LicenseFilter, pagination: PaginationInput): LicensePage!
    customers(q: String, pagination: PaginationInput): CustomerPage!
    machines(filter: MachineFilter, pagination: PaginationInput): MachinePage!
    auditLogs(filter: AuditFilter, pagination: PaginationInput): AuditLogPage!
    products: [Product!]!
    policies(productId: ID): [Policy!]!
    featureModules: [FeatureModule!]!
    overview: OverviewData!
    revenueIntelligence: RevenueIntelligence!
    securityStatus: SecurityStatus!
  }
`;
