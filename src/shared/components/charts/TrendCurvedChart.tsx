import React, { useState, useRef, useMemo } from 'react';
import { toPersianDigits, formatPersianToman } from '../../../../shared/utils/numberUtils';
import { Crown, Users, TrendingUp, Sparkles, CreditCard, Flame } from 'lucide-react';

/** Series colors read DS roles (ADR-033): VIP = reward, signups = neutral ink. SVG uses style, not attributes, so var() resolves. */
const REWARD = 'var(--icon-reward)';
const NEUTRAL = 'var(--text-default)';
const AXIS = 'var(--text-subtlest)';

export interface AnalyticsBucket {
  key: string;
  label: string;
  subLabel?: string;
  signups: number;
  vipConversions: number;
  revenue?: number;
  conversionRate?: number;
  isCurrentPeriod?: boolean;
}

export interface TrendCurvedChartProps {
  buckets: AnalyticsBucket[];
  windowSignups: number;
  windowVips: number;
  windowConversionRate: number;
  windowRevenue: number;
  windowActiveUsers: number;
  windowAOV: number;
  timeRangeLabel: string;
}

// Generate smooth cubic Bézier spline path through coordinates
function generateCurvedPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    // Catmull-Rom to Cubic Bézier conversion
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return d;
}

export const TrendCurvedChart: React.FC<TrendCurvedChartProps> = ({
  buckets,
  windowSignups,
  windowVips,
  windowConversionRate,
  windowRevenue,
  windowActiveUsers,
  windowAOV,
  timeRangeLabel
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // SVG Dimension Constants
  const viewBoxWidth = 840;
  const viewBoxHeight = 240;
  const paddingX = 42;
  const paddingTop = 30;
  const paddingBottom = 45;
  const plotWidth = viewBoxWidth - paddingX * 2;
  const plotHeight = viewBoxHeight - paddingTop - paddingBottom;
  const baselineY = paddingTop + plotHeight;

  // Compute Volume Scaling
  const maxVolume = useMemo(() => {
    const maxVal = Math.max(
      1,
      ...buckets.map(b => b.signups),
      ...buckets.map(b => b.vipConversions)
    );
    // 20% headroom so peak point doesn't touch the top
    return Math.ceil(maxVal * 1.25);
  }, [buckets]);

  // Map Data to SVG Coordinates
  const { signupPoints, vipPoints, xCoords } = useMemo(() => {
    const count = buckets.length;
    if (count === 0) return { signupPoints: [], vipPoints: [], xCoords: [] };

    const xCoordsArr: number[] = [];
    const sPoints: { x: number; y: number }[] = [];
    const vPoints: { x: number; y: number }[] = [];

    buckets.forEach((b, index) => {
      const x = count === 1 
        ? paddingX + plotWidth / 2 
        : paddingX + (index / (count - 1)) * plotWidth;

      const ySignups = Math.max(
        paddingTop,
        baselineY - (b.signups / maxVolume) * plotHeight
      );
      const yVip = Math.max(
        paddingTop,
        baselineY - (b.vipConversions / maxVolume) * plotHeight
      );

      xCoordsArr.push(x);
      sPoints.push({ x, y: ySignups });
      vPoints.push({ x, y: yVip });
    });

    return { signupPoints: sPoints, vipPoints: vPoints, xCoords: xCoordsArr };
  }, [buckets, maxVolume, baselineY, plotHeight, plotWidth, paddingX, paddingTop]);

  // Generate SVG Spline and Area Paths
  const signupLinePath = useMemo(() => generateCurvedPath(signupPoints), [signupPoints]);
  const vipLinePath = useMemo(() => generateCurvedPath(vipPoints), [vipPoints]);

  const signupAreaPath = useMemo(() => {
    if (signupPoints.length < 2) return '';
    const lastX = signupPoints[signupPoints.length - 1].x;
    const firstX = signupPoints[0].x;
    return `${signupLinePath} L ${lastX.toFixed(1)} ${baselineY} L ${firstX.toFixed(1)} ${baselineY} Z`;
  }, [signupLinePath, signupPoints, baselineY]);

  const vipAreaPath = useMemo(() => {
    if (vipPoints.length < 2) return '';
    const lastX = vipPoints[vipPoints.length - 1].x;
    const firstX = vipPoints[0].x;
    return `${vipLinePath} L ${lastX.toFixed(1)} ${baselineY} L ${firstX.toFixed(1)} ${baselineY} Z`;
  }, [vipLinePath, vipPoints, baselineY]);

  // Handle pointer tracking for closest point
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!containerRef.current || buckets.length === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clientX / rect.width));
    const targetX = ratio * viewBoxWidth;

    // Find nearest point
    let closestIdx = 0;
    let minDiff = Infinity;
    xCoords.forEach((x, idx) => {
      const diff = Math.abs(x - targetX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoveredIndex(closestIdx);
  };

  const handlePointerLeave = () => {
    setHoveredIndex(null);
  };

  const activeBucket = hoveredIndex !== null && buckets[hoveredIndex] ? buckets[hoveredIndex] : null;

  return (
    <div className="surface-z1 border-standard radius-container p-4 sm:p-5 space-y-4 shadow-raised relative overflow-hidden">
      {/* Header & Integrated Macro Window Metrics (Seamless, no divider cuts) */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 radius-control-sm bg-reward-subtle text-reward flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-role-primary">
                روند مقایسه‌ای و پیوسته جذب و تبدیل به VIP
              </h3>
              <p className="text-xs text-role-secondary mt-0.5">
                جریان پیوسته تغییرات حجم ورودی و نرخ تبدیل سامورایی‌ها در {timeRangeLabel}
              </p>
            </div>
          </div>
        </div>

        {/* Legend Pills & Stream Identity */}
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-2 surface-z2 px-2 py-1 radius-control-sm">
            <span className="w-2.5 h-2.5 radius-pill bg-neutral-bold" />
            <span className="text-role-primary font-semibold text-xs">ثبت‌نام جدید</span>
          </div>
          <div className="flex items-center gap-2 surface-z2 px-2 py-1 radius-control-sm">
            <span className="w-2.5 h-2.5 radius-pill bg-reward-bold" />
            <span className="text-reward font-bold text-xs">تبدیل سامورایی VIP</span>
          </div>
        </div>
      </div>

      {/* Integrated Macro Metric Badges (Replaces the 4 duplicate bulky cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="surface-z2 radius-control p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-role-secondary">
            <span>ثبت‌نام در بازه</span>
            <Users className="w-3.5 h-3.5 text-role-secondary" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-role-primary font-mono">
              {toPersianDigits(windowSignups)}
            </span>
            <span className="text-xs text-role-muted">کاربر جدید</span>
          </div>
        </div>

        <div className="surface-z2 radius-control p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-role-secondary">
            <span>تبدیل به VIP</span>
            <Crown className="w-3.5 h-3.5 text-reward" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-reward font-mono">
              {toPersianDigits(windowVips)}
            </span>
            <span className="text-xs text-reward font-bold">
              ({toPersianDigits(windowConversionRate)}٪ تبدیل)
            </span>
          </div>
        </div>

        <div className="surface-z2 radius-control p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-role-secondary">
            <span>درآمد تحقق‌یافته</span>
            <CreditCard className="w-3.5 h-3.5 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <span className="text-lg font-bold text-role-primary font-mono">
              {formatPersianToman(windowRevenue)}
            </span>
          </div>
        </div>

        <div className="surface-z2 radius-control p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-role-secondary">
            <span>کاربران فعال نبرد</span>
            <Flame className="w-3.5 h-3.5 text-role-muted" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-role-primary font-mono">
              {toPersianDigits(windowActiveUsers)}
            </span>
            <span className="text-xs text-role-muted">جنگجوی فعال</span>
          </div>
        </div>
      </div>

      {/* Curved Spline Chart Area */}
      <div 
        ref={containerRef}
        className="relative w-full overflow-hidden select-none touch-none pt-2"
      >
        <svg
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          className="w-full h-48 sm:h-64 overflow-visible"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <defs>
            {/* Soft Ambient Linear Gradients */}
            <linearGradient id="gradient-signups" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: NEUTRAL }} stopOpacity="0.22" />
              <stop offset="85%" style={{ stopColor: NEUTRAL }} stopOpacity="0.02" />
              <stop offset="100%" style={{ stopColor: NEUTRAL }} stopOpacity="0" />
            </linearGradient>

            <linearGradient id="gradient-vip" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: REWARD }} stopOpacity="0.38" />
              <stop offset="85%" style={{ stopColor: REWARD }} stopOpacity="0.04" />
              <stop offset="100%" style={{ stopColor: REWARD }} stopOpacity="0" />
            </linearGradient>

          </defs>

          {/* Background Grid Lines (Subtle horizontal guidelines) */}
          {[0, 0.33, 0.66, 1].map((ratio) => {
            const y = paddingTop + (1 - ratio) * plotHeight;
            const value = Math.round(ratio * maxVolume);
            return (
              <g key={ratio}>
                <line
                  x1={paddingX}
                  y1={y}
                  x2={viewBoxWidth - paddingX}
                  y2={y}
                  style={{ stroke: 'var(--border-default)' }}
                  strokeDasharray="4 6"
                  strokeWidth="1"
                />
                <text
                  x={paddingX - 10}
                  y={y + 4}
                  style={{ fill: AXIS }}
                  fontSize="10"
                  textAnchor="end"
                  fontFamily="inherit"
                  className="font-mono select-none"
                >
                  {toPersianDigits(value)}
                </text>
              </g>
            );
          })}

          {/* Filled Area Under Spline Curves */}
          {signupAreaPath && (
            <path
              d={signupAreaPath}
              fill="url(#gradient-signups)"
              className="transition-opacity duration-[var(--duration-slow)] motion-reduce:transition-none pointer-events-none"
            />
          )}
          {vipAreaPath && (
            <path
              d={vipAreaPath}
              fill="url(#gradient-vip)"
              className="transition-opacity duration-[var(--duration-slow)] motion-reduce:transition-none pointer-events-none"
            />
          )}

          {/* Smooth Continuous Spline Lines */}
          {signupLinePath && (
            <path
              d={signupLinePath}
              fill="none"
              style={{ stroke: NEUTRAL }}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-opacity duration-[var(--duration-slow)] motion-reduce:transition-none"
            />
          )}
          {vipLinePath && (
            <path
              d={vipLinePath}
              fill="none"
              style={{ stroke: REWARD }}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-opacity duration-[var(--duration-slow)] motion-reduce:transition-none"
            />
          )}

          {/* Interactive Guide Line and Floating Point Rings on Hover */}
          {hoveredIndex !== null && xCoords[hoveredIndex] !== undefined && (
            <g>
              {/* Vertical Crosshair Line */}
              <line
                x1={xCoords[hoveredIndex]}
                y1={paddingTop - 5}
                x2={xCoords[hoveredIndex]}
                y2={baselineY}
                style={{ stroke: 'var(--border-bold)' }}
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />

              {/* Signups Indicator Dot */}
              <circle
                cx={signupPoints[hoveredIndex]?.x}
                cy={signupPoints[hoveredIndex]?.y}
                r="6"
                style={{ fill: NEUTRAL, stroke: 'var(--surface-raised)' }}
                strokeWidth="2"
              />

              {/* VIP Conversions Indicator Dot */}
              <circle
                cx={vipPoints[hoveredIndex]?.x}
                cy={vipPoints[hoveredIndex]?.y}
                r="7"
                style={{ fill: REWARD, stroke: 'var(--surface-raised)' }}
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* X-Axis Date Labels along the Bottom */}
          {buckets.map((b, idx) => {
            const x = xCoords[idx];
            if (x === undefined) return null;
            const isHovered = hoveredIndex === idx;

            // Skip some labels on dense charts to avoid crowding
            const shouldRenderLabel = 
              buckets.length <= 8 || 
              idx === 0 || 
              idx === buckets.length - 1 || 
              idx % Math.ceil(buckets.length / 7) === 0;

            if (!shouldRenderLabel && !isHovered) return null;

            return (
              <text
                key={b.key}
                x={x}
                y={baselineY + 20}
                style={{ fill: isHovered ? REWARD : AXIS }}
                fontSize={isHovered ? '11' : '10'}
                fontWeight={isHovered ? 'bold' : 'normal'}
                textAnchor="middle"
                fontFamily="inherit"
                className="select-none transition-colors"
              >
                {b.label}
              </text>
            );
          })}
        </svg>

        {/* Floating Tooltip Box on Active Hover */}
        {activeBucket && hoveredIndex !== null && xCoords[hoveredIndex] !== undefined && (
          <div
            style={{
              left: `${Math.max(12, Math.min(88, (xCoords[hoveredIndex] / viewBoxWidth) * 100))}%`,
              transform: 'translateX(-50%)',
              top: '8px'
            }}
            className="absolute z-20 pointer-events-none surface-z2 border-standard radius-container px-4 py-2 shadow-overlay text-xs backdrop-blur-md animate-in fade-in motion-reduce:animate-none duration-[var(--duration-fast)] min-w-48"
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-subtle font-bold text-role-primary">
              <span>{activeBucket.label}</span>
              {activeBucket.subLabel && (
                <span className="text-xs text-role-muted font-mono font-normal">
                  {activeBucket.subLabel}
                </span>
              )}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-role-secondary">
                  <span className="w-2 h-2 radius-pill bg-neutral-bold" />
                  <span>ثبت‌نام جدید:</span>
                </span>
                <span className="font-mono font-bold text-role-primary">
                  {toPersianDigits(activeBucket.signups)} نفر
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-reward">
                  <span className="w-2 h-2 radius-pill bg-reward-bold" />
                  <span>تبدیل VIP:</span>
                </span>
                <span className="font-mono font-bold text-reward">
                  {toPersianDigits(activeBucket.vipConversions)} نفر
                </span>
              </div>

              <div className="flex items-center justify-between pt-1 text-role-muted text-xs">
                <span>نرخ تبدیل این مقطع:</span>
                <span className="font-mono font-bold text-role-primary">
                  {toPersianDigits(activeBucket.conversionRate || 0)}٪
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Insight (Seamless without harsh divider line) */}
      <div className="surface-z2 radius-control p-3 text-xs text-role-secondary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-reward shrink-0" />
          <span>
            در بازه انتخابی ({timeRangeLabel})، نرخ تبدیل کلی{' '}
            <strong className="text-role-primary">{toPersianDigits(windowConversionRate)}٪</strong> با مجموع درآمد{' '}
            <strong className="text-role-primary">{formatPersianToman(windowRevenue)}</strong> و میانگین هر خرید{' '}
            <strong className="text-role-primary">{formatPersianToman(windowAOV)}</strong> ثبت گردیده است.
          </span>
        </div>
        <span className="text-xs text-role-muted font-mono shrink-0">
          مبنا: تقویم هجری شمسی و لاگ‌های دیتابیس
        </span>
      </div>
    </div>
  );
};
