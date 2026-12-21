import React from 'react';
import { Spinner } from './Spinner';

/**
 * Product button (ADR-036). One component for every <button> in the product; the look comes from the
 * `btn-contract-*` classes in src/styles/tokens.css (same tokens as the DS Button).
 *
 * The responsive profile owns dimensions. A page may position or stretch an action,
 * but never choose its padding, elevation, type or pressed state.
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
  loading?: boolean;
  fullWidth?: boolean;
  /** The compact pass control lives alongside the other status controls. */
  placement?: 'hub';
}

export function actionClass(variant: ButtonVariant, className = '') {
  return `btn-contract-${variant} ds-action focus-ring-tactical ${className}`.trim();
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  placement,
  loading = false,
  fullWidth = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}) => {
  const classes = actionClass(variant, [
    fullWidth && 'w-full',
    placement === 'hub' && variant === 'mastery' && 'layout-hub-control hit-y-44',
    className,
  ].filter(Boolean).join(' '));
  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest} aria-busy={loading || rest['aria-busy']}>
      <span className="ds-action-content">{children}</span>
      {loading ? <span className="ds-action-busy"><Spinner size="sm" label="در حال انجام" /></span> : null}
    </button>
  );
};
