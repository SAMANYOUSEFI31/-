import { Card, Spinner } from '../../../design-system';
import React from 'react';

interface ViewLoadingSkeletonProps {
  title?: string;
}

export const ViewLoadingSkeleton: React.FC<ViewLoadingSkeletonProps> = ({ 
  title = 'در حال فراخوانی پایگاه داده و ماژول‌های بوشیدو...' 
}) => {
  return (
    <div
      className="w-full ds-page-stack animate-pulse motion-reduce:animate-none"
      dir="rtl"
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      {/* Header skeleton */}
      <Card className="flex items-center justify-between">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="h-6 w-48 max-w-full surface-z2 radius-control" />
          <div className="h-3.5 w-64 max-w-full surface-z2 opacity-70 radius-control-sm" />
        </div>
        <div className="flex items-center gap-2 text-role-muted text-xs font-bold">
          <Spinner size="sm" />
          <span className="hidden sm:inline">{title}</span>
        </div>
      </Card>

      {/* Grid cards skeleton */}
      <div className="grid grid-cols-1 @xl:grid-cols-3 gap-4">
        {[1, 2, 3].map(i => (
          <Card key={i} className="space-y-3">
            <div className="h-4 w-24 surface-z2 opacity-80 radius-control-sm" />
            <div className="h-8 w-16 surface-z2 radius-control" />
            <div className="h-3 w-full surface-z2 opacity-50 radius-indicator" />
          </Card>
        ))}
      </div>

      {/* Main content skeleton block */}
      <Card className="space-y-4">
        <div className="h-5 w-40 surface-z2 radius-control" />
        <div className="space-y-2 pt-2">
          <div className="h-12 w-full surface-z2 opacity-60 radius-container" />
          <div className="h-12 w-full surface-z2 opacity-60 radius-container" />
          <div className="h-12 w-full surface-z2 opacity-60 radius-container" />
        </div>
      </Card>
    </div>
  );
};
