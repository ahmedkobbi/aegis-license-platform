/**
 * Aegis Customer Portal — standalone Next.js app entry.
 *
 * Per master spec §5: "apps/portal/ — Next.js — customer self-service portal"
 * Per §8.6: "Customer Portal (Next.js — apps/portal)"
 *
 * In the full monorepo, this app runs on port 3001 and shares the
 * @aegis/ui, @aegis/shared-types, and @aegis/crypto packages.
 * The root app's CustomerPortal component is the reference implementation
 * that would be copied here.
 *
 * To run: cd apps/portal && pnpm dev (starts on :3001)
 */
export default function PortalPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>Aegis Customer Portal</h1>
      <p>This is the standalone portal app. In the full monorepo, this would import the CustomerPortal component from the shared root project.</p>
      <p>To run the full portal demo: use the root app and open the command palette (Cmd+K) → &quot;Open customer portal&quot;.</p>
    </div>
  );
}
