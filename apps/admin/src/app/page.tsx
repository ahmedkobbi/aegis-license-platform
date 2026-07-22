/**
 * Aegis Admin Dashboard — standalone Next.js app entry.
 *
 * Per master spec §5: "apps/admin/ — Next.js — internal dashboard"
 * Per §8.5: "Admin Dashboard (Next.js — apps/admin)"
 *
 * In the full monorepo, this app runs on port 3000 and shares the
 * @aegis/ui, @aegis/shared-types, and @aegis/crypto packages.
 * The root app's admin dashboard is the reference implementation
 * that would be moved here.
 *
 * To run: cd apps/admin && pnpm dev (starts on :3000)
 */
export default function AdminPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>Aegis Admin Dashboard</h1>
      <p>This is the standalone admin app. In the full monorepo, this would import the admin dashboard components from the shared root project.</p>
      <p>To run the full admin demo: use the root app with `pnpm dev` (starts on :3000).</p>
    </div>
  );
}
