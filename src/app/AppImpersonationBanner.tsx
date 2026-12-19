import React from 'react';
import { Eye, ShieldCheck } from 'lucide-react';
import { AdminUserItem } from '../../shared/types';
import { PageContainer } from '../shared/components/layout/PageContainer';

import { Button } from '../design-system';
export interface AppImpersonationBannerProps {
  impersonatingUser: AdminUserItem;
  onExitImpersonation: () => void;
}

/**
 * Sticky admin-impersonation strip shown above the hub bar.
 * Presentational only — exit flow stays in App orchestration.
 */
export function AppImpersonationBanner({
  impersonatingUser,
  onExitImpersonation
}: AppImpersonationBannerProps) {
  return (
    <div className="bg-info-subtle border-b border-info py-2 px-4 sticky top-0 layer-sticky shadow-raised backdrop-blur-md">
      <PageContainer
        padding="none"
        className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 text-info font-bold">
          <Eye className="w-4 h-4 text-info animate-pulse motion-reduce:animate-none shrink-0" />
          <span>
            حالت شبیه‌سازی کاربر: در حال بررسی سامانه از دید «{impersonatingUser.name}»
          </span>
          <span className="text-xs surface-z1 text-info border border-info-subtle px-2 py-0.5 radius-pill font-mono hidden md:inline-block">
            {impersonatingUser.id}
          </span>
        </div>
        <Button variant="inverse"
          onClick={onExitImpersonation}
          type="button"
          className="min-h-9 font-bold text-xs px-4 py-2 inline-flex items-center gap-2 shrink-0 focus-ring-tactical"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>بازگشت به حساب مدیریت</span>
        </Button>
      </PageContainer>
    </div>
  );
}
