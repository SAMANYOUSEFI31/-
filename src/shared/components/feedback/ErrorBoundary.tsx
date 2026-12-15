import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ShieldAlert, RotateCcw, RefreshCw, AlertTriangle, Home } from 'lucide-react';
import { clearUserLocalState, getActiveAccountId, safeRemoveLocalStorage } from '../../../sync/storageUtils';
import { clearSessionToken } from '../../auth/sessionTokenStore';

import { Button } from '../../../design-system';
interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught runtime error caught by Bushido ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetLocal = () => {
    try {
      const activeId = getActiveAccountId();
      clearUserLocalState(activeId);
      clearUserLocalState(null); // Clear guest storage too
      safeRemoveLocalStorage('bushido_discipline_os_v1');
      safeRemoveLocalStorage('bushido_system_state_v1');
      safeRemoveLocalStorage('bushido_active_account_id');
      clearSessionToken();
      sessionStorage.clear();
    } catch (e) {
      console.warn('Failed to clear storage:', e);
    }
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div 
          className="min-h-dvh surface-z0 text-role-primary flex items-center justify-center p-4 font-sans"
          dir="rtl"
        >
          <div className="w-full max-w-lg surface-z1 border-standard radius-overlay p-6 sm:p-8 space-y-6 shadow-raised">
            
            {/* Header Icon & Title */}
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 radius-control bg-danger-subtle border border-danger-subtle flex items-center justify-center text-danger shrink-0 shadow-raised">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-role-primary tracking-tight">
                  مهار خطای غیرمنتظره سامانه
                </h1>
                <p className="text-sm text-role-secondary leading-relaxed">
                  سیستم محافظت بوشیدو خطای رندرینگ را کنترل کرده تا یکپارچگی داده‌های شما حفظ شود.
                </p>
              </div>
            </div>

            {/* Error detail banner */}
            {import.meta.env.DEV ? (
              <div className="surface-z0 border border-danger-subtle radius-container p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-danger">
                  <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
                  <span>پیام خطا (محیط توسعه):</span>
                </div>
                <p className="text-xs font-mono text-role-primary break-words leading-relaxed">
                  {this.state.error?.message || 'یک خطای نامشخص در رابط کاربری رخ داده است.'}
                </p>
                {this.state.errorInfo?.componentStack && (
                  <details className="mt-2 text-xs text-role-muted font-mono">
                    <summary className="cursor-pointer text-role-secondary hover:text-role-primary">نمایش ردپای کامپوننت‌ها</summary>
                    <pre className="mt-2 p-2 surface-z2 border-standard radius-control-sm overflow-x-auto text-xs text-role-secondary text-start whitespace-pre-wrap" dir="ltr">
                      {this.state.errorInfo.componentStack}
                    </pre>
                  </details>
                )}
              </div>
            ) : (
              <div className="surface-z0 border-standard radius-container p-4 text-center space-y-2">
                <p className="text-xs text-role-secondary leading-relaxed">
                  اطلاعات و رکوردهای شما در حافظه محلی ذخیره شده‌اند. با کلیک روی دکمه زیر، سامانه به‌صورت خودکار بازیابی می‌شود.
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button variant="mastery"
                type="button"
                onClick={this.handleReload}
                className="w-full sm:flex-1 py-3 px-4 font-bold text-sm flex items-center justify-center gap-2 shadow-raised touch-manipulation focus-ring-tactical"
                title="بارگذاری مجدد بدون دستکاری و حذف داده‌های ثبت‌شده"
              >
                <RefreshCw className="w-4 h-4" />
                <span>بارگذاری مجدد (حفظ تمام داده‌ها)</span>
              </Button>

              <Button variant="secondary"
                type="button"
                onClick={this.handleResetLocal}
                className="w-full sm:w-auto py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 shadow-raised touch-manipulation focus-ring-tactical"
                title="پاکسازی کش محلی مرورگر و بازنشانی وضعیت اولیه"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی کامل حافظه موقت</span>
              </Button>
            </div>

            {/* Footer notice */}
            <p className="text-xs text-role-muted text-center leading-relaxed border-t border-standard pt-4">
              داده‌های ثبت‌شده و گزارش‌های روزانه شما کاملاً امن هستند؛ دکمه «بارگذاری مجدد» صفحه را بدون پاکسازی داده‌ها بازیابی می‌کند.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
