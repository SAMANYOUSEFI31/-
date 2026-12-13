// Vercel build: apply Prisma migrations when a database is connected, then build.
// Without a database URL it only builds (the app then works only for the read-only sample).
// Migrations use the direct (unpooled) URL when the provider gives one (Neon/Vercel Postgres).
import { execSync } from 'node:child_process';

const pick = (...names) => names.map((n) => (process.env[n] || '').trim()).find(Boolean) || '';
const direct = pick('DATABASE_URL_UNPOOLED', 'POSTGRES_URL_NON_POOLING', 'DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL');
const run = (cmd, env = process.env) => execSync(cmd, { stdio: 'inherit', env });

if (direct) {
  console.log('[vercel-build] database connected: prisma migrate deploy');
  try {
    run('npx prisma migrate deploy', { ...process.env, DATABASE_URL: direct });
  } catch (err) {
    // Never block the deploy on it (the build worked without this step before);
    // the Vercel build log shows Prisma's own error for whoever sets the database up.
    console.warn('[vercel-build] WARNING: prisma migrate deploy failed; building anyway.', err?.message || err);
  }
} else {
  console.log('[vercel-build] no database URL: skipping migrations');
}
run('npm run build');
