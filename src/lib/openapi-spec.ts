/**
 * OpenAPI 3.1 specification — auto-served at /api/v1/openapi
 *
 * Per master spec §10: "OpenAPI 3.1 spec documenting every endpoint."
 *
 * This file generates a complete OpenAPI spec from a metadata registry.
 * Each route is defined with its path, method, auth requirement, request
 * schema, response schema, and rate limit info.
 *
 * The spec is served at GET /api/v1/openapi and can be consumed by:
 *   - Swagger UI (https://swagger.io/tools/swagger-ui/)
 *   - Postman (import → OpenAPI)
 *   - Redoc (https://redocly.com/redoc)
 *   - SDK generators (openapi-generator)
 */

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Aegis License Platform API',
    description: 'Enterprise Licensing, Entitlement & Authentication Platform.\n\nAll mutating endpoints require:\n- `aegis_access_token` cookie (JWT, 15min TTL)\n- `x-csrf-token` header matching the `csrf-token` cookie (double-submit pattern)\n\nServer-to-server calls use `x-api-key` header instead.\n\nRate limits are per-IP + per-route.',
    version: '1.0.0',
    contact: { name: 'Aegis Support', email: 'support@aegis-demo.io' },
    license: { name: 'Proprietary', url: 'https://aegis-demo.io/eula' },
  },
  servers: [
    { url: 'https://api.aegis-demo.io', description: 'Production' },
    { url: 'https://staging.api.aegis-demo.io', description: 'Staging' },
    { url: 'http://localhost:3000', description: 'Local dev' },
  ],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'aegis_access_token',
        description: 'JWT access token set by the BFF on login. httpOnly — not readable by JS.',
      },
      apiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description: 'Server-to-server API key (SHA-256 hashed at rest).',
      },
      csrfToken: {
        type: 'apiKey',
        in: 'header',
        name: 'x-csrf-token',
        description: 'Double-submit CSRF token. Must match the csrf-token cookie value.',
      },
    },
    schemas: {
      // ── Common ────────────────────────────────────────────────────
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message', 'requestId'],
            properties: {
              code: { type: 'string', example: 'UNAUTHORIZED' },
              message: { type: 'string', example: 'Authentication required' },
              details: { type: 'object' },
              requestId: { type: 'string', format: 'uuid' },
            },
          },
        },
      },
      SuccessMeta: {
        type: 'object',
        properties: {
          requestId: { type: 'string', format: 'uuid' },
          total: { type: 'integer' },
          page: { type: 'integer' },
          pageSize: { type: 'integer' },
        },
      },

      // ── Auth ──────────────────────────────────────────────────────
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 1, maxLength: 256 },
          remember: { type: 'boolean', default: true },
        },
      },
      LoginResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'ok' },
          user: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              email: { type: 'string' },
              role: { type: 'string', enum: ['OWNER', 'ADMIN', 'BILLING', 'SUPPORT', 'READONLY', 'DEVELOPER'] },
              organizationId: { type: 'string' },
            },
          },
          expiresIn: { type: 'integer', example: 900 },
        },
      },
      SignupRequest: {
        type: 'object',
        required: ['email', 'password', 'organizationId'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 12, maxLength: 128 },
          organizationId: { type: 'string' },
          name: { type: 'string', maxLength: 100 },
        },
      },
      RefreshRequest: {
        type: 'object',
        required: ['refreshToken'],
        properties: { refreshToken: { type: 'string' } },
      },
      RefreshResponse: {
        type: 'object',
        properties: {
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
          tokenType: { type: 'string', example: 'Bearer' },
          expiresIn: { type: 'integer', example: 900 },
        },
      },

      // ── License ───────────────────────────────────────────────────
      License: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          key: { type: 'string', example: 'AEGIS-7K2P-9XQR-4M1T-VBWZ' },
          productId: { type: 'string' },
          policyId: { type: 'string' },
          customerId: { type: 'string' },
          status: { type: 'string', enum: ['PENDING', 'ACTIVE', 'TRIAL', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'BANNED'] },
          issuedAt: { type: 'string', format: 'date-time' },
          expiresAt: { type: 'string', format: 'date-time', nullable: true },
          entitlements: { type: 'object' },
          certificate: { type: 'string', nullable: true },
          machineCount: { type: 'integer' },
          customer: { type: 'object', nullable: true },
          productName: { type: 'string', nullable: true },
        },
      },
      ActivateRequest: {
        type: 'object',
        required: ['licenseKey', 'fingerprint', 'machineName', 'os', 'appVersion'],
        properties: {
          licenseKey: { type: 'string', pattern: '^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$' },
          fingerprint: { type: 'string', pattern: '^sha256:[0-9a-f]{64}' },
          machineName: { type: 'string', maxLength: 128 },
          os: { type: 'string', maxLength: 64 },
          appVersion: { type: 'string', maxLength: 32 },
        },
      },
      ActivateResponse: {
        type: 'object',
        properties: {
          activationId: { type: 'string' },
          certificate: { type: 'string', description: 'Ed25519-signed offline certificate (JWT format)' },
          expiresAt: { type: 'string', format: 'date-time' },
          entitlements: { type: 'object' },
          nextHeartbeatBy: { type: 'string', format: 'date-time' },
          license: { type: 'object' },
          signingPublicKey: { type: 'string', description: 'Ed25519 public key (hex) for offline verification' },
        },
      },
      HeartbeatRequest: {
        type: 'object',
        required: ['certificate', 'fingerprint'],
        properties: {
          certificate: { type: 'string', description: 'The signed certificate from activation or previous heartbeat' },
          fingerprint: { type: 'string', pattern: '^sha256:[0-9a-f]{64}' },
        },
      },
      ValidateRequest: {
        type: 'object',
        required: ['licenseKey', 'fingerprint'],
        properties: {
          licenseKey: { type: 'string', pattern: '^AEGIS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$' },
          fingerprint: { type: 'string', pattern: '^sha256:[0-9a-f]{64}' },
        },
      },

      // ── Customer ──────────────────────────────────────────────────
      Customer: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string', nullable: true },
          plan: { type: 'string', enum: ['starter', 'pro', 'enterprise'] },
          locale: { type: 'string', enum: ['en', 'fr', 'ar', 'ru', 'zh-Hans'] },
          country: { type: 'string', nullable: true },
          countryFlag: { type: 'string', nullable: true },
          walletBalanceCents: { type: 'integer' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },

      // ── Machine ───────────────────────────────────────────────────
      Machine: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          licenseId: { type: 'string' },
          fingerprint: { type: 'string' },
          name: { type: 'string', nullable: true },
          os: { type: 'string', nullable: true },
          appVersion: { type: 'string', nullable: true },
          country: { type: 'string', nullable: true },
          countryFlag: { type: 'string', nullable: true },
          lockState: { type: 'string', enum: ['NORMAL', 'WARNED', 'LOCKED', 'WIPED'] },
          lastSeenAt: { type: 'string', format: 'date-time' },
        },
      },

      // ── Audit ─────────────────────────────────────────────────────
      AuditLog: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          actorId: { type: 'string', nullable: true },
          actor: { type: 'string' },
          action: { type: 'string', example: 'license.issue' },
          targetType: { type: 'string', example: 'License' },
          targetId: { type: 'string' },
          targetLabel: { type: 'string', nullable: true },
          ip: { type: 'string', nullable: true },
          metadata: { type: 'object' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },

      // ── Feature Module ────────────────────────────────────────────
      FeatureModule: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          key: { type: 'string', example: 'dark-web' },
          name: { type: 'string', example: 'Dark Web Monitoring' },
          description: { type: 'string' },
          category: { type: 'string', enum: ['core', 'security', 'billing', 'intelligence', 'integration', 'developer'] },
          icon: { type: 'string' },
          enabled: { type: 'boolean' },
          healthStatus: { type: 'string', enum: ['healthy', 'degraded', 'down', 'unknown'] },
          healthMessage: { type: 'string', nullable: true },
          requiredEnvVars: { type: 'array', items: { type: 'string' } },
          missingEnvVars: { type: 'array', items: { type: 'string' } },
          dependencies: { type: 'array', items: { type: 'string' } },
          envReady: { type: 'boolean' },
        },
      },

      // ── Coupon ────────────────────────────────────────────────────
      Coupon: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          code: { type: 'string', example: 'WELCOME20' },
          description: { type: 'string', nullable: true },
          discountType: { type: 'string', enum: ['percent', 'fixed', 'trial_extension', 'feature_unlock'] },
          discountValue: { type: 'integer' },
          maxRedemptions: { type: 'integer', nullable: true },
          redemptionsCount: { type: 'integer' },
          active: { type: 'boolean' },
          newCustomersOnly: { type: 'boolean' },
          startsAt: { type: 'string', format: 'date-time', nullable: true },
          endsAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },

      // ── Webhook ───────────────────────────────────────────────────
      WebhookEndpoint: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          url: { type: 'string', format: 'uri' },
          events: { type: 'array', items: { type: 'string' } },
          signingSecret: { type: 'string', description: 'Masked — only shown once at creation' },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },

      // ── Health ────────────────────────────────────────────────────
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'healthy' },
          version: { type: 'string', example: '1.0.0' },
          timestamp: { type: 'string', format: 'date-time' },
          uptime: { type: 'string' },
          checks: {
            type: 'object',
            properties: {
              database: { type: 'object', properties: { status: { type: 'string' }, latencyMs: { type: 'integer' } } },
              features: { type: 'object' },
            },
          },
        },
      },
    },
  },
  paths: {
    // ── Health ─────────────────────────────────────────────────────
    '/api/health': {
      get: {
        summary: 'Health check',
        description: 'Returns system health + feature availability. Not auth-protected (for load balancers).',
        tags: ['System'],
        security: [],
        responses: {
          '200': { description: 'System healthy', content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } } } },
          '503': { description: 'Database unavailable', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },

    // ── Auth ───────────────────────────────────────────────────────
    '/api/bff/auth/login': {
      post: {
        summary: 'Login (BFF)',
        description: 'Authenticates the user + sets httpOnly cookies. Anti-enumeration: same response for wrong email vs wrong password.',
        tags: ['Auth'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } },
        responses: {
          '200': { description: 'Login successful', content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginResponse' } } } },
          '401': { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '429': { description: 'Rate limited (10/min)', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/bff/auth/logout': {
      post: {
        summary: 'Logout (BFF)',
        description: 'Revokes the refresh token in DB, adds access JTI to revocation set, clears all cookies.',
        tags: ['Auth'],
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/api/bff/auth/me': {
      get: {
        summary: 'Current user (BFF)',
        description: 'Returns the authenticated user from the access token cookie. Role synced from DB (never trusts stale token role).',
        tags: ['Auth'],
        security: [{ sessionCookie: [] }],
        responses: {
          '200': { description: 'Authenticated', content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginResponse' } } } },
          '401': { description: 'Not authenticated', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/v1/auth/signup': {
      post: {
        summary: 'Sign up',
        description: 'Creates a new user. Verification token sent via email only — never returned in response. Anti-enumeration: same response for duplicate email.',
        tags: ['Auth'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SignupRequest' } } } },
        responses: {
          '201': { description: 'Account created' },
          '422': { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '429': { description: 'Rate limited (5/min)', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        summary: 'Refresh token',
        description: 'Rotates the refresh token. Reuse detection: presenting a revoked token revokes the entire family.',
        tags: ['Auth'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RefreshRequest' } } } },
        responses: {
          '200': { description: 'New tokens', content: { 'application/json': { schema: { $ref: '#/components/schemas/RefreshResponse' } } } },
          '401': { description: 'Invalid/expired token', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/v1/auth/forgot-password': {
      post: {
        summary: 'Forgot password',
        description: 'Sends a password reset link if the email exists. Always returns success (anti-enumeration). Rate limited (5/min).',
        tags: ['Auth'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' } } } } } },
        responses: { '200': { description: 'Reset link sent (if email exists)' } },
      },
    },
    '/api/v1/auth/reset-password': {
      post: {
        summary: 'Reset password',
        description: 'Resets password using a single-use token. Revokes all sessions after reset.',
        tags: ['Auth'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['token', 'newPassword'], properties: { token: { type: 'string' }, newPassword: { type: 'string', minLength: 12, maxLength: 128 } } } } } },
        responses: { '200': { description: 'Password reset' } },
      },
    },

    // ── Licenses ───────────────────────────────────────────────────
    '/api/v1/licenses': {
      get: {
        summary: 'List licenses',
        tags: ['Licenses'],
        security: [{ sessionCookie: [] }, { apiKey: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['ACTIVE', 'TRIAL', 'PENDING', 'SUSPENDED', 'EXPIRED', 'REVOKED', 'BANNED'] } },
          { name: 'policy', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search by key, customer email/name, product name' },
        ],
        responses: {
          '200': { description: 'Paginated licenses', content: { 'application/json': { schema: { type: 'object', properties: { data: { type: 'object', properties: { licenses: { type: 'array', items: { $ref: '#/components/schemas/License' } } } }, meta: { $ref: '#/components/schemas/SuccessMeta' } } } } } },
          '401': { description: 'Unauthorized', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
      post: {
        summary: 'Issue a new license',
        description: 'Generates a cryptographically random key, signs an Ed25519 certificate on first activation, writes an audit log.',
        tags: ['Licenses'],
        security: [{ sessionCookie: [] }, { apiKey: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['productId', 'policyId', 'customerId'], properties: { productId: { type: 'string' }, policyId: { type: 'string' }, customerId: { type: 'string' }, metadata: { type: 'object' } } } } } },
        responses: {
          '201': { description: 'License issued', content: { 'application/json': { schema: { $ref: '#/components/schemas/License' } } } },
          '401': { description: 'Unauthorized' },
          '404': { description: 'Product/Policy/Customer not found' },
        },
      },
    },
    '/api/v1/licenses/activate': {
      post: {
        summary: 'Activate a license',
        description: 'SDK endpoint. Verifies the license, checks max activations, signs an Ed25519 certificate. Rate limited (100/min). Idempotent via Idempotency-Key.',
        tags: ['Licenses', 'SDK'],
        security: [],
        parameters: [{ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' }, description: 'Prevents duplicate activations on retry' }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ActivateRequest' } } } },
        responses: {
          '200': { description: 'License activated', content: { 'application/json': { schema: { $ref: '#/components/schemas/ActivateResponse' } } } },
          '404': { description: 'License not found' },
          '403': { description: 'License banned/revoked/suspended/expired' },
          '409': { description: 'Max activations reached' },
          '429': { description: 'Rate limited (100/min)' },
        },
      },
    },
    '/api/v1/licenses/heartbeat': {
      post: {
        summary: 'Heartbeat',
        description: 'SDK endpoint. Refreshes the certificate, delivers pending commands (LOCK/WIPE). Rate limited (200/min).',
        tags: ['Licenses', 'SDK'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/HeartbeatRequest' } } } },
        responses: {
          '200': { description: 'Heartbeat OK', content: { 'application/json': { schema: { type: 'object', properties: { certificate: { type: 'string' }, pendingCommand: { type: 'object', nullable: true }, licenseStatus: { type: 'string' } } } } } },
          '401': { description: 'License revoked/suspended/banned' },
        },
      },
    },
    '/api/v1/validate': {
      post: {
        summary: 'Validate license (lightweight)',
        description: 'SDK endpoint. Checks license validity without issuing a new certificate. Rate limited (200/min).',
        tags: ['Licenses', 'SDK'],
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ValidateRequest' } } } },
        responses: {
          '200': { description: 'Validation result', content: { 'application/json': { schema: { type: 'object', properties: { valid: { type: 'boolean' }, status: { type: 'string' } } } } } },
          '404': { description: 'License not found' },
        },
      },
    },

    // ── Customers ──────────────────────────────────────────────────
    '/api/v1/customers': {
      get: {
        summary: 'List customers',
        tags: ['Customers'],
        security: [{ sessionCookie: [] }, { apiKey: [] }],
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
        ],
        responses: { '200': { description: 'Paginated customers' }, '401': { description: 'Unauthorized' } },
      },
      post: {
        summary: 'Create customer',
        tags: ['Customers'],
        security: [{ sessionCookie: [] }, { apiKey: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email' }, name: { type: 'string' }, plan: { type: 'string' }, locale: { type: 'string' }, country: { type: 'string' }, countryFlag: { type: 'string' } } } } } },
        responses: { '201': { description: 'Customer created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Customer' } } } }, '409': { description: 'Email already exists' } },
      },
    },

    // ── Machines ───────────────────────────────────────────────────
    '/api/v1/machines': {
      get: {
        summary: 'List machines',
        tags: ['Machines'],
        security: [{ sessionCookie: [] }, { apiKey: [] }],
        parameters: [
          { name: 'lockState', in: 'query', schema: { type: 'string', enum: ['NORMAL', 'WARNED', 'LOCKED', 'WIPED'] } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Paginated machines' } },
      },
    },

    // ── Audit ──────────────────────────────────────────────────────
    '/api/v1/audit': {
      get: {
        summary: 'List audit logs',
        tags: ['Audit'],
        security: [{ sessionCookie: [] }],
        parameters: [
          { name: 'actor', in: 'query', schema: { type: 'string' } },
          { name: 'action', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Paginated audit logs' } },
      },
      post: {
        summary: 'Create audit log entry',
        tags: ['Audit'],
        security: [{ sessionCookie: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['action', 'targetType', 'targetId'], properties: { action: { type: 'string' }, targetType: { type: 'string' }, targetId: { type: 'string' }, targetLabel: { type: 'string' }, metadata: { type: 'object' } } } } } },
        responses: { '201': { description: 'Audit log created' } },
      },
    },
    '/api/v1/audit/verify': {
      get: {
        summary: 'Verify audit log integrity chain',
        description: 'Walks the hash chain + reports any broken links (tampering evidence).',
        tags: ['Audit'],
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Chain verification result' } },
      },
    },

    // ── Overview ───────────────────────────────────────────────────
    '/api/v1/overview': {
      get: {
        summary: 'Dashboard overview',
        description: 'All KPIs + charts + recent activity in one call. Cached aggressively (p95 < 150ms).',
        tags: ['Dashboard'],
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Overview data' }, '401': { description: 'Unauthorized' } },
      },
    },

    // ── Modules ────────────────────────────────────────────────────
    '/api/v1/modules': {
      get: {
        summary: 'List feature modules',
        description: 'Returns all 28 activatable modules with health status, env readiness, and dependencies.',
        tags: ['Modules'],
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Module list + summary' } },
      },
      patch: {
        summary: 'Activate/deactivate a module',
        description: 'OWNER/ADMIN only. Core modules cannot be deactivated. Dependencies + env vars checked before activation.',
        tags: ['Modules'],
        security: [{ sessionCookie: [] }, { csrfToken: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['key', 'enabled'], properties: { key: { type: 'string' }, enabled: { type: 'boolean' } } } } } },
        responses: { '200': { description: 'Module updated', content: { 'application/json': { schema: { $ref: '#/components/schemas/FeatureModule' } } } }, '403': { description: 'Core module or missing role' }, '409': { description: 'Dependency not enabled' } },
      },
    },

    // ── Coupons ────────────────────────────────────────────────────
    '/api/v1/coupons': {
      get: { summary: 'List coupons', tags: ['Billing'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Coupon list' } } },
      post: { summary: 'Create coupon', tags: ['Billing'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'Coupon created' } } },
    },
    '/api/v1/coupons/validate': {
      post: { summary: 'Validate coupon (no redemption)', tags: ['Billing'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Validation result' } } },
    },
    '/api/v1/coupons/redeem': {
      post: { summary: 'Redeem coupon (atomic)', tags: ['Billing'], security: [{ sessionCookie: [] }, { csrfToken: [] }], description: 'Atomic transaction with race condition prevention via updateMany WHERE guard.', responses: { '201': { description: 'Coupon redeemed' }, '409': { description: 'Max redemptions or already redeemed' } } },
    },

    // ── Webhooks ───────────────────────────────────────────────────
    '/api/v1/webhooks': {
      get: { summary: 'List webhook endpoints', tags: ['Webhooks'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Endpoint list' } } },
      post: { summary: 'Create webhook endpoint', tags: ['Webhooks'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'Endpoint created' } } },
    },
    '/api/v1/webhooks/stripe': {
      post: { summary: 'Stripe webhook receiver', description: 'HMAC-SHA256 signature verification mandatory. Fail-closed if secret missing.', tags: ['Webhooks'], security: [], responses: { '200': { description: 'Event processed' }, '400': { description: 'Invalid signature' }, '503': { description: 'Webhook secret not configured' } } },
    },
    '/api/v1/webhooks/nowpayments': {
      post: { summary: 'NOWPayments IPN receiver', description: 'HMAC-SHA256 signature verification mandatory. Amount bounds checked.', tags: ['Webhooks'], security: [], responses: { '200': { description: 'IPN processed' } } },
    },
    '/api/v1/webhooks/simulate': {
      post: { summary: 'Simulate webhook delivery', description: 'Sends a real HTTP POST with HMAC signature to a configured endpoint. Rate limited (20/min).', tags: ['Webhooks'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '200': { description: 'Simulation result' } } },
    },

    // ── Passkey ────────────────────────────────────────────────────
    '/api/v1/passkey/auth/options': {
      post: { summary: 'WebAuthn auth options', description: 'Returns challenge for navigator.credentials.get(). Discoverable credentials (passkeys).', tags: ['Auth', 'Passkey'], security: [], responses: { '200': { description: 'Auth options' } } },
    },
    '/api/v1/passkey/auth/verify': {
      post: { summary: 'Verify WebAuthn assertion', description: 'Decodes CBOR, verifies signature via Web Crypto, checks counter (clone detection), issues JWTs.', tags: ['Auth', 'Passkey'], security: [], responses: { '200': { description: 'Authenticated — JWTs in cookies' }, '401': { description: 'Signature invalid or credential not found' } } },
    },
    '/api/v1/passkey/register/options': {
      post: { summary: 'WebAuthn registration options', tags: ['Auth', 'Passkey'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Registration options' } } },
    },
    '/api/v1/passkey/register/verify': {
      post: { summary: 'Verify WebAuthn attestation', description: 'Decodes attestation object, verifies challenge/origin/RP ID, stores credential.', tags: ['Auth', 'Passkey'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'Passkey registered' } } },
    },

    // ── SSO ────────────────────────────────────────────────────────
    '/api/v1/sso': {
      get: { summary: 'Get SSO configuration', tags: ['SSO'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'SSO config' } } },
      post: { summary: 'Configure SSO', tags: ['SSO'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'SSO configured' } } },
    },
    '/api/v1/sso/acs': {
      post: { summary: 'SAML Assertion Consumer Service', description: 'Receives SAML response, verifies signature/audience/NotOnOrAfter, JIT-provisions user.', tags: ['SSO'], security: [], responses: { '200': { description: 'Session established' }, '401': { description: 'SAML verification failed' } } },
    },
    '/api/v1/sso/metadata': {
      get: { summary: 'SP metadata XML', tags: ['SSO'], security: [], responses: { '200': { description: 'XML metadata', content: { 'application/xml': {} } } } },
    },

    // ── SDK ────────────────────────────────────────────────────────
    '/api/v1/sdk/generate': {
      post: { summary: 'Generate SDK', description: 'Generates working client code in 6 languages via factory pattern.', tags: ['Developer'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'SDK generated' } } },
    },
    '/api/v1/sdk/telemetry': {
      get: { summary: 'SDK telemetry stats', tags: ['Developer'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Telemetry summary' } } },
      post: { summary: 'Report SDK telemetry event', tags: ['Developer'], security: [{ apiKey: [] }], responses: { '201': { description: 'Event recorded' } } },
    },

    // ── Dark Web ───────────────────────────────────────────────────
    '/api/v1/dark-web/scan': {
      post: { summary: 'Run dark web scan', description: 'Scans GitHub Code Search, Gists, and HIBP for leaked data. Rate limited (5/hour).', tags: ['Security'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'Scan complete' } } },
    },
    '/api/v1/dark-web/findings': {
      get: { summary: 'List dark web findings', tags: ['Security'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'Findings list' } } },
    },

    // ── NFT ────────────────────────────────────────────────────────
    '/api/v1/nft/mint': {
      post: { summary: 'Mint license as NFT', description: 'Uses factory pattern to select blockchain adapter. Real ethers.js if configured, simulated otherwise.', tags: ['Developer'], security: [{ sessionCookie: [] }, { csrfToken: [] }], responses: { '201': { description: 'NFT minted' } } },
    },
    '/api/v1/nft/list': {
      get: { summary: 'List minted NFTs', tags: ['Developer'], security: [{ sessionCookie: [] }], responses: { '200': { description: 'NFT list' } } },
    },

    // ── OpenAPI self ───────────────────────────────────────────────
    '/api/v1/openapi': {
      get: { summary: 'This OpenAPI spec', tags: ['System'], security: [], responses: { '200': { description: 'OpenAPI 3.1 JSON' } } },
    },
  },
  tags: [
    { name: 'System', description: 'Health + OpenAPI' },
    { name: 'Auth', description: 'Login, signup, refresh, passkey, SSO' },
    { name: 'Licenses', description: 'Issue, activate, heartbeat, validate, revoke' },
    { name: 'SDK', description: 'Endpoints called by the SDK (no auth — uses license key)' },
    { name: 'Customers', description: 'Customer CRUD' },
    { name: 'Machines', description: 'Machine listing + remote commands' },
    { name: 'Audit', description: 'Immutable audit log + integrity chain' },
    { name: 'Dashboard', description: 'Overview + analytics' },
    { name: 'Modules', description: 'Feature module activation/deactivation' },
    { name: 'Billing', description: 'Coupons, pricing, wallet' },
    { name: 'Webhooks', description: 'Endpoints, delivery, simulation' },
    { name: 'Passkey', description: 'WebAuthn/FIDO2 passkey endpoints' },
    { name: 'SSO', description: 'SAML SSO + SCIM provisioning' },
    { name: 'Developer', description: 'SDK generation, telemetry, NFT minting' },
    { name: 'Security', description: 'Dark web monitoring, ZTNA, cert pinning' },
  ],
} as const;
