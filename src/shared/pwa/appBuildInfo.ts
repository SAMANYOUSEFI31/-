/**
 * Per-deploy build stamp injected by the Vite bushido-sw-build plugin.
 * Falls back to a stable placeholder in unit tests / non-Vite runners.
 */
declare const __BUSHIDO_BUILD_ID__: string | undefined;

function readInjectedBuildId(): string {
  try {
    if (typeof __BUSHIDO_BUILD_ID__ === 'string' && __BUSHIDO_BUILD_ID__.length > 0) {
      return __BUSHIDO_BUILD_ID__;
    }
  } catch {
    // Non-Vite environments may not define the constant.
  }
  return 'dev-local';
}

/** Canonical app/build identifier shared by the client and service worker handshake. */
export const APP_BUILD_ID = readInjectedBuildId();

/** @deprecated Prefer APP_BUILD_ID — kept for older tests that mentioned APP_SW_VERSION. */
export const APP_SW_VERSION = APP_BUILD_ID;

export function getAppBuildId(): string {
  return APP_BUILD_ID;
}

export function applyBuildStampToDocument(doc: Document = document): void {
  if (typeof doc === 'undefined' || !doc.documentElement) return;
  doc.documentElement.dataset.bushidoBuild = APP_BUILD_ID;
  let meta = doc.querySelector('meta[name="bushido-build"]');
  if (!meta) {
    meta = doc.createElement('meta');
    meta.setAttribute('name', 'bushido-build');
    doc.head?.appendChild(meta);
  }
  meta.setAttribute('content', APP_BUILD_ID);
  if (typeof window !== 'undefined') {
    (window as unknown as { __BUSHIDO_BUILD_ID__?: string }).__BUSHIDO_BUILD_ID__ = APP_BUILD_ID;
  }
}
