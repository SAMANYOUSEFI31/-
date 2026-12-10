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
    <div className="bg-blue-subtle border-b border-blue py-2.5 px-4 sticky top-0 z-50 shadow-subtle backdrop-blur-md">
      <PageContainer
        padding="none"
        className="flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs"
      >
        <div className="flex items-center gap-2 text-blue font-bold">
          <Eye className="w-4 h-4 text-blue animate-pulse motion-reduce:animate-none shrink-0" />
          <span>
            حالت شبیه‌سازی کاربر: در حال بررسی سامانه از دید «{impersonatingUser.name}»
          </span>
          <span className="text-[10px] surface-z1 text-blue border border-blue-subtle px-2 py-0.5 radius-capsule font-mono hidden md:inline-block">
            {impersonatingUser.id}
          </span>
        </div>
        <button
          onClick={onExitImpersonation}
          className="bg-blue hover:brightness-110 text-canvas-root font-black text-xs px-3.5 py-1.5 radius-component transition cursor-pointer flex items-center gap-1.5 shadow-subtle shrink-0 active:scale-95 focus-ring-tactical"
        >
          <ShieldCheck className="w-4 h-4 text-canvas-root" />
          <span>بازگشت به حساب مدیریت</span>
        </button>
      </PageContainer>
    </div>
  );
}
