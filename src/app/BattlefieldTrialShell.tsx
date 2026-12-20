import { StrictMode, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Flame, Menu, Route, Swords, Target, UserRound } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { getPathForTab } from './routing/routerUtils';
import { ButtonLink } from '../design-system';
import { BushidoLogo } from '../shared/components/brand/BushidoLogo';
import { PageContainer } from '../shared/components/layout/PageContainer';
import { NavbarMobileNav } from '../shared/components/layout/navbar/NavbarMobileNav';
import { NavbarNavRail } from '../shared/components/layout/navbar/NavbarNavRail';
import { useNavRailExpanded } from '../shared/hooks/useNavRailExpanded';
import { useWindowSizeClass } from '../shared/hooks/useWindowSizeClass';
import { BattlefieldTrial } from '../features/battlefield/trial/BattlefieldTrial';
import '@fontsource-variable/vazirmatn/wght.css';
import '../styles/tokens.css';
import '../index.css';

// Isolated Vite entry: no account, sync, service worker, or live data providers.
const navigation = {
  activeTab: 'battlefield',
  mainTabs: [
    { id: 'battlefield', icon: Swords, label: 'میدان', shortLabel: 'میدان' },
    { id: 'dashboard', icon: Route, label: 'مسیر', shortLabel: 'مسیر' },
    { id: 'goals', icon: Target, label: 'اهداف', shortLabel: 'اهداف' },
    { id: 'profile', icon: Menu, label: 'بیشتر', shortLabel: 'بیشتر' },
  ],
  metrics: { elapsedDays: 12, pureStreak: 5 },
  displayedIncompleteCount: 0,
  userProfile: { isVip: false },
  handleTabClick(tab: string) {
    if (tab === 'battlefield') window.scrollTo({ top: 0 });
    else window.location.assign(getPathForTab(tab));
  },
};

function TrialShell() {
  const size = useWindowSizeClass();
  const compact = size === 'compact';
  const [expanded, , toggle] = useNavRailExpanded(compact ? 'medium' : size);
  const reduceMotion = useReducedMotion();
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.shellChrome = compact ? 'compact' : 'docked';
    if (!compact) dataset.railExpanded = String(expanded);
    return () => {
      delete dataset.shellChrome;
      delete dataset.railExpanded;
    };
  }, [compact, expanded]);

  const brand = (
    <div className="flex items-center justify-center h-11 gap-2">
      <BushidoLogo />
      {!compact && expanded && <span className="font-bold">بوشیدو</span>}
    </div>
  );
  const season = (
    <span className="text-sm font-semibold whitespace-nowrap">
      {compact || expanded ? 'فصل اول · ' : ''}روز {toPersianDigits(navigation.metrics.elapsedDays)}
    </span>
  );
  const streak = (
    <span className="inline-flex items-center justify-center gap-1 leading-none text-streak text-xs font-semibold whitespace-nowrap">
      <Flame aria-hidden className="size-4" />
      {toPersianDigits(navigation.metrics.pureStreak)} روز
      {!compact && expanded && ' زنجیره'}
    </span>
  );
  const account = (
    <ButtonLink variant="ghost" href="/more" aria-label="حساب کاربری"
      className={`inline-flex items-center gap-3 h-11 min-w-11 radius-control text-sm font-semibold ${!compact && expanded ? 'w-full px-3' : 'justify-center'}`}>
      <UserRound aria-hidden className="size-5" />
      {!compact && expanded && 'حساب کاربری'}
    </ButtonLink>
  );
  return (
    <>
      {compact ? (
        <>
          <header className="sticky top-0 layer-sticky surface-shell pt-safe" id="top-hub-bar">
            <PageContainer padding="hub" className="flex items-center gap-3 h-14">
              {brand}
              {season}
              <div className="ms-auto">{streak}</div>
              {account}
            </PageContainer>
          </header>
          <NavbarMobileNav {...navigation} shouldReduceMotion={reduceMotion} />
        </>
      ) : (
        <NavbarNavRail {...navigation} sizeClass={size} railExpanded={expanded} onToggleRailExpanded={toggle}
          brand={brand} account={account}
          hub={<div className="flex flex-col gap-2 items-center py-4 surface-z1 radius-control">{season}{streak}</div>}
        />
      )}
      <main className={compact ? 'layout-clear-bottom-nav' : 'layout-main-offset-rail py-6'}>
        <PageContainer>
          <BattlefieldTrial />
        </PageContainer>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><TrialShell /></StrictMode>);
