import React, { Component, ErrorInfo, ReactNode, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { getActiveAccountId, setAsideStoredState } from '../../../sync/storageUtils';
import { canReloadAfterCrash, reloadAfterCrash, reopenOnNewBuild } from '../../pwa/chunkRecovery';
import { reportCrash } from '../../analytics/crashReport';

import { Button, Card, Spinner } from '../../../design-system';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  /** The one silent reload is on its way; draw a loader, not a message. */
  reloading: boolean;
  componentStack: string | null;
}

/**
 * Last resort for a crash in the app frame itself (ADR-045); a crash inside a section stays in
 * that section (SectionBoundary). The first crash reloads the app silently; only
 * if it crashes again does this screen appear. No button here deletes anything the user wrote.
 */
export class ErrorBoundary extends Component<Props, State> {
  public state: State = { error: null, reloading: false, componentStack: null };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    // In development the error itself is what the developer needs to see.
    return { error, reloading: !import.meta.env?.DEV && canReloadAfterCrash() };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught runtime error caught by Bushido ErrorBoundary:', error, errorInfo);
    reportCrash('frame', null, error);
    this.setState({ componentStack: errorInfo.componentStack ?? null });
    if (this.state.reloading) {
      void reloadAfterCrash().then((ok) => {
        if (!ok) this.setState({ reloading: false });
      });
    }
  }

  public render() {
    const { error, reloading, componentStack } = this.state;
    if (!error) return this.props.children;
    if (reloading) {
      return (
        <div className="min-h-dvh surface-z0 flex items-center justify-center" dir="rtl">
          <Spinner label="در حال باز کردن" />
        </div>
      );
    }
    return <CrashScreen error={error} componentStack={componentStack} atHome={isAtHome()} signedIn={Boolean(getActiveAccountId())} online={navigator.onLine !== false} />;
  }
}

function isAtHome(): boolean {
  return typeof window === 'undefined' || ['/', '/battlefield'].includes(window.location.pathname);
}

/** Starts from a fresh copy (account or sample); the old copy and the unsent queue are kept. */
function reopenFresh() {
  setAsideStoredState(getActiveAccountId());
  window.location.reload();
}

export interface CrashScreenProps {
  error: Error;
  componentStack?: string | null;
  /** Crashed on the home page, so «رفتن به میدان» would lead back here. */
  atHome: boolean;
  signedIn: boolean;
  online: boolean;
}

export function CrashScreen({ error, componentStack, atHome, signedIn, online }: CrashScreenProps) {
  useEffect(() => reopenOnNewBuild(), []);
  return (
    <div className="min-h-dvh surface-z0 text-role-primary flex items-center justify-center p-4 font-sans" dir="rtl">
      <Card className="w-full max-w-lg space-y-6" role="alert">
        <div className="space-y-2">
          <h1 className="ds-page-title">صفحه درست باز نشد</h1>
          <p className="text-sm text-role-secondary leading-relaxed">
            مشکل از بوشیدو است، نه از تو. چیزی از نوشته‌های ذخیره‌شده‌ات پاک نشده است.
          </p>
        </div>

        {import.meta.env?.DEV && (
          <pre className="surface-z2 radius-control p-4 overflow-x-auto text-xs text-role-secondary whitespace-pre-wrap" dir="ltr">
            {error.message}
            {componentStack}
          </pre>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <Button variant="primary" onClick={() => window.location.reload()} className="w-full sm:flex-1">
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>دوباره باز کن</span>
          </Button>
          {atHome ? (
            online && (
              <Button variant="secondary" onClick={reopenFresh} className="w-full sm:flex-1">
                {signedIn ? 'گرفتن دوباره از حساب' : 'باز کردن نمونهٔ تازه'}
              </Button>
            )
          ) : (
            <Button variant="secondary" onClick={() => window.location.assign('/')} className="w-full sm:flex-1">
              رفتن به میدان
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
