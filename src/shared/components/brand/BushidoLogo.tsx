import React from 'react';

export type BushidoLogoVariant =
  | 'mark-white'
  | 'mark-black'
  | 'lockup-white'
  | 'lockup-black'
  | 'wordmark-white'
  | 'app-icon';

const VARIANT_SRC: Record<BushidoLogoVariant, string> = {
  'mark-white': '/brand/bushido-mark-white.svg',
  'mark-black': '/brand/bushido-mark-black.svg',
  'lockup-white': '/brand/bushido-lockup-white.svg',
  'lockup-black': '/brand/bushido-lockup-black.svg',
  'wordmark-white': '/brand/bushido-wordmark-white.svg',
  'app-icon': '/icon-512.svg',
};

/** Aspect ratios from design-system Logos viewBoxes. */
const VARIANT_ASPECT: Record<BushidoLogoVariant, number> = {
  'mark-white': 889 / 950,
  'mark-black': 889 / 950,
  'lockup-white': 2246 / 950,
  'lockup-black': 2246 / 950,
  'wordmark-white': 1.8,
  'app-icon': 1,
};

export interface BushidoLogoProps {
  variant?: BushidoLogoVariant;
  /** Height in px; width is derived from the asset aspect to avoid layout shift. */
  size?: number;
  className?: string;
  alt?: string;
  decorative?: boolean;
  title?: string;
}

/**
 * Official Bushido mark / lockup from design-system/assets/Logos.
 * Rendered as <img> — fills are baked in (not currentColor).
 */
export const BushidoLogo: React.FC<BushidoLogoProps> = ({
  variant = 'mark-white',
  size = 32,
  className = '',
  alt = 'نشان بوشیدو',
  decorative = false,
  title,
}) => {
  const aspect = VARIANT_ASPECT[variant];
  const width = Math.round(size * aspect);
  const height = size;

  const hasHeightOverride = /\b!?h-/.test(className);
  const sizeStyle = hasHeightOverride
    ? ({ aspectRatio: `${width} / ${height}`, width: 'auto' } as React.CSSProperties)
    : ({
        aspectRatio: `${width} / ${height}`,
        height: size,
        width: 'auto',
      } as React.CSSProperties);

  return (
    <img
      src={VARIANT_SRC[variant]}
      alt={decorative ? '' : alt}
      title={title}
      width={width}
      height={height}
      draggable={false}
      decoding="async"
      className={`block shrink-0 select-none max-w-none ${className}`.trim()}
      style={sizeStyle}
      aria-hidden={decorative || undefined}
    />
  );
};
