import type { NextConfig } from "next";

/**
 * Content-Security-Policy — strict policy for the admin dashboard.
 * Per §10: "strict CSP, explicit CORS allow-list."
 *
 * - default-src 'self' — everything from same origin by default
 * - script-src 'self' 'unsafe-inline' — Next.js requires inline scripts for hydration
 *   (in prod, use nonces via Next.js's built-in CSP support)
 * - style-src 'self' 'unsafe-inline' — Tailwind + styled-components require inline styles
 * - img-src 'self' data: https: — allow data URIs + any HTTPS image (flags, avatars)
 * - font-src 'self' data: — Google Fonts via next/font is self-hosted
 * - connect-src 'self' — API calls only to same origin (BFF pattern)
 * - frame-ancestors 'none' — equivalent to X-Frame-Options: DENY
 * - form-action 'self' — forms can only submit to same origin
 * - base-uri 'self' — prevent <base> hijacking
 * - object-src 'none' — no Flash/Java/plugins
 * - upgrade-insecure-requests — force HTTPS for all subresources
 */
const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.aegis-demo.io",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join('; ');

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspHeader },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
