/** «حساب» and its pages (ADR-048). Ids are the router's tab ids. */
export type AccountSection = 'profile' | 'settings' | 'help' | 'support';

const SECTIONS: readonly string[] = ['profile', 'settings', 'help', 'support'];

export function isAccountSection(tab: string): tab is AccountSection {
  return SECTIONS.includes(tab);
}
