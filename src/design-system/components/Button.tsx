import React from 'react';
import { Spinner } from './Spinner';

/**
 * Product button (ADR-036). One component for every <button> in the product; the look comes from the
 * `btn-contract-*` classes in src/styles/tokens.css (same tokens as the DS Button).
 *
 * `size` gives the DS control scale. Leave it out when the call site lays the button out itself
 * (full-width rows, icon squares, inline links): then only the variant look applies.
 */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'inverse'
  | 'danger'
  | 'danger-subtle'
  | 'danger-ghost'
  | 'mastery'
  | 'icon'
  | 'link';

export interface ButtonProps extends React.ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  glow?: boolean;
}

const SIZE_CLASS = {
  sm: 'inline-flex items-center justify-center gap-2 whitespace-nowrap min-h-11 px-3 label-md',
  md: 'inline-flex items-center justify-center gap-2 whitespace-nowrap min-h-11 px-4 label-md',
  lg: 'inline-flex items-center justify-center gap-2 whitespace-nowrap min-h-12 px-6 label-md',
} as const;

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size,
  loading = false,
  fullWidth = false,
  glow = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}) => {
  const classes = [
    `btn-contract-${variant}`,
    size ? SIZE_CLASS[size] : '',
    fullWidth ? 'w-full' : '',
    glow && variant === 'primary' ? 'shadow-brand-glow' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size="sm" label="در حال انجام" /> : null}
      {children}
    </button>
  );
};
