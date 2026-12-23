import React, { Component, ErrorInfo, ReactNode } from 'react';
import { canReloadAfterCrash, reloadAfterCrash } from '../../pwa/chunkRecovery';
import { reportCrash } from '../../analytics/crashReport';
import { ViewLoadingSkeleton } from './ViewLoadingSkeleton';
import { ViewUnavailable } from './lazyView';

interface Props {
  /** Moving to another section clears the failure. */
  section: string;
  children: ReactNode;
}

interface State {
  failedSection: string | null;
  reloading: boolean;
}

/**
 * Keeps a crash inside the section it happened in (ADR-050): the navigation and the other sections
 * keep working. The first crash reloads silently; if it crashes again, the section shows the calm
 * notice, and opens by itself once a fixed version is deployed.
 */
export class SectionBoundary extends Component<Props, State> {
  public state: State = { failedSection: null, reloading: false };

  public static getDerivedStateFromError(): Partial<State> {
    return { failedSection: '', reloading: !import.meta.env?.DEV && canReloadAfterCrash() };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Section crashed:', this.props.section, error, errorInfo);
    reportCrash('section', this.props.section, error);
    this.setState({ failedSection: this.props.section });
    if (this.state.reloading) {
      void reloadAfterCrash().then((ok) => {
        if (!ok) this.setState({ reloading: false });
      });
    }
  }

  public componentDidUpdate(previous: Props) {
    if (previous.section !== this.props.section && this.state.failedSection !== null && !this.state.reloading) {
      this.setState({ failedSection: null });
    }
  }

  public render() {
    if (this.state.failedSection === null) return this.props.children;
    if (this.state.reloading) return <ViewLoadingSkeleton />;
    return <ViewUnavailable reason="unavailable" busy={false} onRetry={() => window.location.reload()} />;
  }
}
