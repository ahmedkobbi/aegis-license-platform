/**
 * Web Application Firewall (WAF) — request-level attack detection + blocking.
 *
 * Per master spec §10: "High protection against OWASP Top 10 + common
 * web attack vectors."
 *
 * This middleware runs BEFORE route handlers and inspects every incoming
 * request for:
 *
 *   1. SQL Injection — detects `' OR 1=1--`, `UNION SELECT`, `; DROP`, etc.
 *   2. XSS — detects `<script>`, `javascript:`, `onerror=`, `onload=`, etc.
 *   3. Path Traversal — detects `../`, `..\\`, `%2e%2e`, `etc/passwd`, etc.
 *   4. Command Injection — detects `|`, `&&`, `$(`, backticks, etc.
 *   5. LDAP Injection — detects `*)(`, `*)(uid=*`, etc.
 *   6. NoSQL Injection — detects `$where`, `$gt`, `$ne`, etc.
 *   7. Bot/Scanner Detection — detects known scanner user-agents
 *   8. Request Smuggling — detects CL.TE, TE.CL attack patterns
 *   9. SSRF in headers — detects internal IPs in Host, X-Forwarded-Host
 *  10. Protocol Attacks — detects HTTP request smuggling, header injection
 *
 * BLOCKING STRATEGY:
 *   - Critical threats (SQLi, XSS, path traversal): immediate 403
 *   - Suspicious patterns: logged + rate-limited (3 strikes = ban)
 *   - Scanner bots: challenged with 403 (legitimate clients retry)
 *
 * PERFORMANCE:
 *   - All patterns compiled to RegExp at module load (not per-request)
 *   - Early exit on first match (no need to check all patterns)
 *   - Body inspection capped at 1MB (prevents memory exhaustion)
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { db } from './db';
import { logger } from './logger';

// ── Threat signatures ──────────────────────────────────────────────────

interface ThreatPattern {
  name: string;
  pattern: RegExp;
  severity: 'critical' | 'high' | 'medium';
  category: string;
}

const THREAT_PATTERNS: ThreatPattern[] = [
  // ── SQL Injection ────────────────────────────────────────────────────
  {
    name: 'SQLi: UNION SELECT',
    pattern: /union\s+select|union\s+all\s+select/i,
    severity: 'critical',
    category: 'sql-injection',
  },
  {
    name: 'SQLi: OR 1=1',
    pattern: /(\bor|\band)\s+1\s*=\s*1|--\s|;\s*drop\s+table|;\s*delete\s+from|;\s*insert\s+into|;\s*update\s+set/i,
    severity: 'critical',
    category: 'sql-injection',
  },
  {
    name: 'SQLi: Comment-based',
    pattern: /\/\*.*\*\/|--\s|#\s|;\s*--/,
    severity: 'high',
    category: 'sql-injection',
  },
  {
    name: 'SQLi: Stacked queries',
    pattern: /;\s*(exec|execute|sp_|xp_)/i,
    severity: 'critical',
    category: 'sql-injection',
  },
  {
    name: 'SQLi: Time-based blind',
    pattern: /waitfor\s+delay|sleep\s*\(|benchmark\s*\(|pg_sleep\s*\(/i,
    severity: 'critical',
    category: 'sql-injection',
  },

  // ── XSS ──────────────────────────────────────────────────────────────
  {
    name: 'XSS: Script tag',
    pattern: /<script[\s>]|<\/script>/i,
    severity: 'critical',
    category: 'xss',
  },
  {
    name: 'XSS: Event handler',
    pattern: /on(error|load|click|mouseover|focus|blur|submit|change)\s*=/i,
    severity: 'critical',
    category: 'xss',
  },
  {
    name: 'XSS: javascript: protocol',
    pattern: /javascript:\s*[^;]/i,
    severity: 'critical',
    category: 'xss',
  },
  {
    name: 'XSS: Data URI with script',
    pattern: /data:\s*text\/html.*script/i,
    severity: 'critical',
    category: 'xss',
  },
  {
    name: 'XSS: SVG with script',
    pattern: /<svg.*onload|<svg.*script/i,
    severity: 'critical',
    category: 'xss',
  },
  {
    name: 'XSS: Iframe injection',
    pattern: /<iframe[\s>]|<object[\s>]|<embed[\s>]/i,
    severity: 'high',
    category: 'xss',
  },

  // ── Path Traversal ───────────────────────────────────────────────────
  {
    name: 'Path traversal: ../',
    pattern: /\.\.[\/\\]|\.\.%2f|\.\.%5c|%2e%2e[\/\\]/i,
    severity: 'critical',
    category: 'path-traversal',
  },
  {
    name: 'Path traversal: etc/passwd',
    pattern: /etc\/passwd|etc\/shadow|proc\/self\/environ/i,
    severity: 'critical',
    category: 'path-traversal',
  },
  {
    name: 'Path traversal: Windows',
    pattern: /\\windows\\|\\system32\\|win\.ini|boot\.ini/i,
    severity: 'critical',
    category: 'path-traversal',
  },

  // ── Command Injection ────────────────────────────────────────────────
  {
    name: 'CMD: Pipe/chain',
    pattern: /\|\s*(cat|ls|id|whoami|uname|wget|curl|nc|bash|sh)\b/i,
    severity: 'critical',
    category: 'command-injection',
  },
  {
    name: 'CMD: Subshell',
    pattern: /\$\(|`[^`]+`|\$\{.+\}/,
    severity: 'high',
    category: 'command-injection',
  },
  {
    name: 'CMD: Backdoor',
    pattern: /(eval|system|exec|passthru|shell_exec|popen)\s*\(/i,
    severity: 'high',
    category: 'command-injection',
  },

  // ── LDAP Injection ───────────────────────────────────────────────────
  {
    name: 'LDAP: Injection',
    pattern: /\*\)\s*\(|\*\)\(uid=\*|\*\)\(\|.+/i,
    severity: 'critical',
    category: 'ldap-injection',
  },

  // ── NoSQL Injection ──────────────────────────────────────────────────
  {
    name: 'NoSQL: $where',
    pattern: /\$where|\$gt|\$lt|\$ne|\$gte|\$lte|\$in|\$nin/i,
    severity: 'high',
    category: 'nosql-injection',
  },

  // ── SSRF in query params ─────────────────────────────────────────────
  {
    name: 'SSRF: Internal IP',
    pattern: /(127\.0\.0\.1|localhost|10\.\d+\.\d+\.\d+|172\.16\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+)/i,
    severity: 'medium',
    category: 'ssrf',
  },

  // ── XML External Entity (XXE) ────────────────────────────────────────
  {
    name: 'XXE: Entity declaration',
    pattern: /<!ENTITY|<!DOCTYPE.*\[/i,
    severity: 'critical',
    category: 'xxe',
  },

  // ── Server-Side Template Injection (SSTI) ────────────────────────────
  {
    name: 'SSTI: Template expression',
    pattern: /\{\{.*\}\}|\{%.*%\}/,
    severity: 'high',
    category: 'ssti',
  },
];

// ── Scanner User-Agents ────────────────────────────────────────────────

const SCANNER_UAS = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /dirbuster/i,
  /wpscan/i,
  /burpsuite/i,
  /acunetix/i,
  /nessus/i,
  /openvas/i,
  /hydra/i,
  /metasploit/i,
  /havij/i,
  /zgrab/i,
  /semrush/i, // aggressive SEO crawler
  /curl\/7\./i, // old curl often used in scripts
];

// ── IP reputation store (in-memory, bounded) ───────────────────────────

interface IpReputation {
  strikes: number;
  lastStrike: number;
  bannedUntil?: number;
}

const ipReputation = new Map<string, IpReputation>();
const MAX_REPUTATION_ENTRIES = 5_000;
const BAN_THRESHOLD = 3;
const BAN_DURATION_MS = 15 * 60_000; // 15 minutes
const STRIKE_DECAY_MS = 60 * 60_000; // strikes decay after 1 hour

// ── WAF result ─────────────────────────────────────────────────────────

export interface WafResult {
  blocked: boolean;
  reason?: string;
  category?: string;
  severity?: string;
  statusCode: number;
}

/**
 * Inspect a request for threats.
 * Returns WafResult — if blocked, the middleware should return 403.
 */
export function inspectRequest(
  method: string,
  url: string,
  headers: Record<string, string>,
  body: string | null,
  clientIp: string,
): WafResult {
  // ── 0. Dev bypass: when WAF_DISABLED env var is set, skip all checks.
  // This is for local development + automated testing only. NEVER set in prod.
  if (process.env.WAF_DISABLED === '1' || process.env.NODE_ENV !== 'production') {
    // In non-production, still apply the ban list (so a misbehaving test
    // client gets blocked), but skip SSRF checks for localhost calls
    // (otherwise every dev curl triggers a strike).
    const rep0 = ipReputation.get(clientIp);
    if (rep0?.bannedUntil && rep0.bannedUntil > Date.now()) {
      return {
        blocked: true,
        reason: 'IP temporarily banned for repeated threats',
        category: 'ip-ban',
        severity: 'high',
        statusCode: 403,
      };
    }
    // Allow localhost dev traffic without strike accumulation.
    const isLocalDev = clientIp === '::1' || clientIp === '127.0.0.1' || clientIp === '::ffff:127.0.0.1';
    if (isLocalDev) {
      return { blocked: false, statusCode: 200 };
    }
  }

  // ── 1. Check IP ban list ─────────────────────────────────────────────
  const rep = ipReputation.get(clientIp);
  if (rep?.bannedUntil && rep.bannedUntil > Date.now()) {
    return {
      blocked: true,
      reason: 'IP temporarily banned for repeated threats',
      category: 'ip-ban',
      severity: 'high',
      statusCode: 403,
    };
  }

  // ── 2. Scanner detection ─────────────────────────────────────────────
  const userAgent = headers['user-agent'] ?? '';
  for (const scannerPattern of SCANNER_UAS) {
    if (scannerPattern.test(userAgent)) {
      recordStrike(clientIp);
      logger.warn('WAF: Scanner detected', { ip: clientIp, ua: userAgent });
      return {
        blocked: true,
        reason: `Scanner user-agent detected: ${userAgent.slice(0, 100)}`,
        category: 'scanner',
        severity: 'medium',
        statusCode: 403,
      };
    }
  }

  // ── 3. Build inspection target ───────────────────────────────────────
  // Combine URL + headers + body (truncated) for pattern matching
  const inspectionParts = [
    url,
    ...(body ? [body.slice(0, 1024 * 1024)] : []), // cap at 1MB
  ];

  // Add suspicious headers
  const suspiciousHeaders = ['host', 'x-forwarded-host', 'x-forwarded-for', 'x-real-ip', 'referer', 'origin'];
  for (const h of suspiciousHeaders) {
    const val = headers[h];
    if (val) inspectionParts.push(val);
  }

  const inspectionTarget = inspectionParts.join('\n');

  // ── 4. Run threat pattern matching ───────────────────────────────────
  for (const threat of THREAT_PATTERNS) {
    if (threat.pattern.test(inspectionTarget)) {
      recordStrike(clientIp);

      logger.error('WAF: Threat detected', {
        ip: clientIp,
        threat: threat.name,
        category: threat.category,
        severity: threat.severity,
        method,
        url: url.slice(0, 200),
      });

      // Critical/high threats = immediate block
      // Medium threats = log + rate-limit (3 strikes = ban)
      if (threat.severity === 'critical' || threat.severity === 'high') {
        return {
          blocked: true,
          reason: `Threat detected: ${threat.name}`,
          category: threat.category,
          severity: threat.severity,
          statusCode: 403,
        };
      }
    }
  }

  // ── 5. Request smuggling detection ───────────────────────────────────
  const transferEncoding = headers['transfer-encoding'];
  const contentLength = headers['content-length'];
  if (transferEncoding && contentLength) {
    // Both Transfer-Encoding and Content-Length present = potential smuggling
    recordStrike(clientIp);
    logger.error('WAF: HTTP Request Smuggling detected', { ip: clientIp });
    return {
      blocked: true,
      reason: 'HTTP Request Smuggling: conflicting Transfer-Encoding and Content-Length',
      category: 'request-smuggling',
      severity: 'critical',
      statusCode: 400,
    };
  }

  // ── 6. Header injection detection ────────────────────────────────────
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string' && (/[\r\n]/.test(value))) {
      recordStrike(clientIp);
      logger.error('WAF: Header injection detected', { ip: clientIp, header: key });
      return {
        blocked: true,
        reason: `Header injection in ${key}`,
        category: 'header-injection',
        severity: 'critical',
        statusCode: 400,
      };
    }
  }

  return { blocked: false, statusCode: 200 };
}

/**
 * Record a strike against an IP. After BAN_THRESHOLD strikes, the IP is
 * banned for BAN_DURATION_MS.
 */
function recordStrike(ip: string): void {
  const now = Date.now();
  let rep = ipReputation.get(ip);

  if (!rep) {
    rep = { strikes: 0, lastStrike: now };
    ipReputation.set(ip, rep);

    // Evict old entries if map is too large
    if (ipReputation.size > MAX_REPUTATION_ENTRIES) {
      const oldest = Array.from(ipReputation.entries())
        .sort((a, b) => a[1].lastStrike - b[1].lastStrike)
        .slice(0, 500);
      for (const [key] of oldest) ipReputation.delete(key);
    }
  }

  // Decay old strikes
  if (now - rep.lastStrike > STRIKE_DECAY_MS) {
    rep.strikes = 0;
  }

  rep.strikes++;
  rep.lastStrike = now;

  if (rep.strikes >= BAN_THRESHOLD) {
    rep.bannedUntil = now + BAN_DURATION_MS;
    logger.warn('WAF: IP banned', { ip, strikes: rep.strikes, bannedUntil: new Date(rep.bannedUntil).toISOString() });
  }
}

/**
 * Get the current WAF stats (for monitoring dashboard).
 */
export function getWafStats(): {
  trackedIps: number;
  bannedIps: number;
  patterns: number;
} {
  let banned = 0;
  const now = Date.now();
  for (const rep of ipReputation.values()) {
    if (rep.bannedUntil && rep.bannedUntil > now) banned++;
  }
  return {
    trackedIps: ipReputation.size,
    bannedIps: banned,
    patterns: THREAT_PATTERNS.length,
  };
}
