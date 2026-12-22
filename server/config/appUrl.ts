/**
 * The public address of this deployment, from server configuration only. Request headers
 * (Host, X-Forwarded-Host) are caller-controlled and never used. Unknown means null.
 */
export function resolvePublicAppUrl(env: Record<string, string | undefined> = process.env): string | null {
  const configured = (env.APP_ORIGIN || env.ALLOWED_ORIGINS || '').split(',')[0].trim();
  const vercelHost =
    env.VERCEL_ENV === 'production'
      ? env.VERCEL_PROJECT_PRODUCTION_URL
      : env.VERCEL_BRANCH_URL || env.VERCEL_URL;
  const candidate = configured || (vercelHost ? `https://${vercelHost}` : '');
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}
