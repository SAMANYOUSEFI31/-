import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { loadSection, reopenOnNewBuild } from '../../pwa/chunkRecovery';
import { InlineNotice, InlineNoticeAction } from './InlineNotice';

type Reason = 'offline' | 'unavailable';

const COPY: Record<Reason, { title: string; body: string }> = {
  offline: {
    title: 'این بخش برای باز شدن اینترنت می‌خواهد',
    body: 'وصل که شوی، خودش باز می‌شود. نوشته‌هایت سر جایشان هستند.'
  },
  unavailable: {
    title: 'این بخش الان باز نشد',
    body: 'نوشته‌هایت سر جایشان هستند و بقیهٔ بخش‌ها کار می‌کنند. چند لحظهٔ دیگر دوباره امتحان کن.'
  }
};

export function ViewUnavailable({ reason, busy, onRetry }: { reason: Reason; busy: boolean; onRetry: () => void }) {
  useEffect(() => reopenOnNewBuild(), []);
  return (
    <div data-testid="view-unavailable">
      <InlineNotice
        icon={CloudOff}
        title={COPY[reason].title}
        action={<InlineNoticeAction onClick={onRetry} loading={busy}>دوباره امتحان کن</InlineNoticeAction>}
      >
        {COPY[reason].body}
      </InlineNotice>
    </div>
  );
}

/**
 * `React.lazy` for a page section, except that a file that cannot be loaded never reaches the
 * error boundary (ADR-045): the app recovers by itself, and only when it cannot, the section
 * shows a calm notice in its own place while the rest of the app keeps working.
 */
export function lazyView<P extends object>(
  load: () => Promise<{ default: React.ComponentType<P> }>
): React.LazyExoticComponent<React.ComponentType<P>> {
  let loaded: React.ComponentType<P> | null = null;
  let lastReason: Reason = 'unavailable';
  let shownBefore = false;

  const Recovering: React.FC<P> = (props) => {
    const [, redraw] = useState(0);
    const [busy, setBusy] = useState(false);
    const running = useRef(false);

    const retry = useCallback(async (asked: boolean) => {
      if (running.current || loaded) return;
      running.current = true;
      setBusy(true);
      const result = await loadSection(load, asked);
      if (result.ok === true) loaded = result.module.default;
      else lastReason = result.reason;
      running.current = false;
      setBusy(false);
      redraw((n) => n + 1);
    }, []);

    useEffect(() => {
      // Coming back to the section later is a new attempt.
      if (shownBefore) void retry(false);
      shownBefore = true;
      const again = () => {
        if (document.visibilityState === 'visible') void retry(false);
      };
      window.addEventListener('online', again);
      document.addEventListener('visibilitychange', again);
      return () => {
        window.removeEventListener('online', again);
        document.removeEventListener('visibilitychange', again);
      };
    }, [retry]);

    if (loaded) return React.createElement(loaded, props);
    return <ViewUnavailable reason={lastReason} busy={busy} onRetry={() => void retry(true)} />;
  };

  return React.lazy(async () => {
    const result = await loadSection(load);
    if (result.ok === true) return result.module;
    lastReason = result.reason;
    return { default: Recovering as React.ComponentType<P> };
  });
}
