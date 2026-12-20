import { Card, Spinner } from '../../../design-system';
import React from 'react';
import { LayoutDashboard, Grid3X3, BarChart3 } from 'lucide-react';

interface ChartLoadingFallbackProps {
  title?: string;
  subtitle?: string;
  type?: 'heatmap' | 'matrix' | 'analytics';
}

export const ChartLoadingFallback: React.FC<ChartLoadingFallbackProps> = ({
  title = 'در حال پردازش داده‌ها و بارگذاری ماژول...',
  subtitle = 'محاسبه ماتریس وفاداری و داده‌های تاکتیکی چرخه',
  type = 'heatmap'
}) => {
  return (
    <Card
      className="space-y-4 select-none"
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      {/* Header skeleton */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="ds-section-icon">
            {type === 'heatmap' ? (
              <Grid3X3 className="w-5 h-5 text-role-secondary" />
            ) : type === 'matrix' ? (
              <BarChart3 className="w-5 h-5 text-role-secondary" />
            ) : (
              <LayoutDashboard className="w-5 h-5 text-role-secondary" />
            )}
          </div>
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-5 w-48 max-w-full surface-z2 radius-control-sm" />
            <div className="h-3 w-64 max-w-full surface-z2 opacity-60 radius-indicator" />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-role-muted font-bold">
          <Spinner size="sm" />
          <span className="hidden sm:inline font-mono text-xs">{title}</span>
          <span className="sr-only">{subtitle}</span>
        </div>
      </div>

      {/* Grid or Skeleton Body based on type */}
      {type === 'heatmap' ? (
        <div className="surface-z2 radius-container p-3 sm:p-4 space-y-3">
          <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-15 lg:grid-cols-18 gap-1 sm:gap-2">
            {Array.from({ length: 90 }, (_, i) => (
              <div 
                key={i} 
                className="h-10 sm:h-11 md:h-12 w-full surface-z0 opacity-50 radius-control-sm border-standard" 
              />
            ))}
          </div>
        </div>
      ) : type === 'matrix' ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Card nested key={i} className="flex items-center justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-32 surface-z3 radius-control-sm" />
                <div className="h-3 w-20 surface-z3 opacity-60 radius-indicator" />
              </div>
              <div className="w-28 h-3 surface-z0 radius-pill border-standard" />
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card nested layout="placeholder" />
          <Card nested layout="placeholder" />
        </div>
      )}
    </Card>
  );
};
