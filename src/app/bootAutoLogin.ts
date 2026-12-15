/**
 * Boot-time automatic quick-login (docs/current/flows/01-app-map.md §boot, architecture.md §4).
 *
 * The automatic admin quick-login is a local development convenience only. A production or
 * staging build never sends it: in production the server always answers 403 (noise + a 2.5s
 * wait on every first visit), and on a reachable staging URL it would make every visitor admin.
 * Manual quick-login buttons stay gated by the server (`isQuickLoginEnabled`).
 */
export interface BootAutoLoginInput {
  /** `import.meta.env.DEV`: true only under the Vite dev server (and the test runner). */
  isDevBuild: boolean;
  hasToken: boolean;
  explicitLogout: boolean;
}

export function shouldAttemptBootQuickLogin(input: BootAutoLoginInput): boolean {
  return input.isDevBuild === true && !input.hasToken && !input.explicitLogout;
}

/** Vite sets DEV=false for every `vite build`, whatever APP_ENV/NODE_ENV the server later gets. */
export function isDevBuild(): boolean {
  try {
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
}
