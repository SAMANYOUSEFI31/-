/**
 * Which primary destination is lit for each page (ADR-048). One rule for the bottom nav and the
 * rail: every page lights exactly one of the four, so the user always sees where they are.
 */
export type PrimaryDestination = 'battlefield' | 'dashboard' | 'goals' | 'profile';

export function primaryDestinationOf(activeTab: string): PrimaryDestination {
  switch (activeTab) {
    case 'battlefield':
    case 'goals':
      return activeTab;
    case 'dashboard':
    case 'cycle':
      return 'dashboard';
    default:
      // «حساب» owns its pages (settings, help, support) and the places opened from its list.
      return 'profile';
  }
}
