import type { FeatureFlags } from '../../../shared/config/featureFlags';

export type AnalyticsPropValue = boolean | number | string;

export interface AnalyticsEventInput {
  name: string;
  props?: Record<string, AnalyticsPropValue>;
  clientTs?: number;
}

export interface BufferedAnalyticsEvent {
  name: string;
  props: Record<string, AnalyticsPropValue>;
  clientTs: string;
  sessionId?: string | null;
  appVersion?: string | null;
}

export interface AnalyticsRuntimeContext {
  isAuthenticated: boolean;
  authToken: string | null;
  analyticsOptOut: boolean;
  featureFlags: FeatureFlags | null;
  sessionId: string | null;
  appVersion: string | null;
}
