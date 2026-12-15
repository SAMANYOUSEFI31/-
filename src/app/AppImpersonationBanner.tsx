import React from 'react';
import { Eye, ShieldCheck } from 'lucide-react';
import { AdminUserItem } from '../types';
import { PageContainer } from '../shared/components/layout/PageContainer';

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
    <div className="bg-info-subtle border-b border-info py-2.5 px-4 sticky top-0 layer-sticky shadow-raised backdrop-blur-md">
      <PageContainer
        padding="none"
        className="flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs"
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
        <button
          onClick={onExitImpersonation}
          className="bg-info-bold hover:brightness-110 text-canvas-root font-bold text-xs px-3.5 py-1.5 radius-control transition cursor-pointer flex items-center gap-1.5 shadow-raised shrink-0 active:scale-95 focus-ring-tactical"
        >
          <ShieldCheck className="w-4 h-4 text-canvas-root" />
          <span>بازگشت به حساب مدیریت</span>
        </button>
      </PageContainer>
    </div>
  );
}
