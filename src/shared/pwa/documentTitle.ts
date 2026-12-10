/**
 * Document title helpers for installed / standalone PWA (BA-24 PR4).
 * Keeps the OS title bar aligned with the active destination.
 */

const BRAND = 'بوشیدو';

const TAB_TITLES: Record<string, string> = {
  battlefield: 'نبرد',
  dashboard: 'داشبورد',
  cycle: 'داشبورد',
  archives: 'بایگانی',
  profile: 'پروفایل',
  settings: 'پروفایل',
  habits: 'پروفایل',
  support: 'پروفایل',
  admin: 'ادمین',
  bootcamp: 'بوت‌کمپ',
  goals: 'اهداف',
  court: 'داشبورد',
  database: 'داشبورد',
};

/** Resolve Persian window title for a main-app tab id. */
export function resolveDocumentTitle(activeTab: string): string {
  const section = TAB_TITLES[activeTab] ?? BRAND;
  if (section === BRAND) return BRAND;
  return `${section} · ${BRAND}`;
}

/** Apply title to document when in a browser/document context. */
export function applyDocumentTitle(activeTab: string): void {
  if (typeof document === 'undefined') return;
  document.title = resolveDocumentTitle(activeTab);
}
