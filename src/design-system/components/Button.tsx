import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'inverse' | 'danger' | 'danger-bold';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  glow?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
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
    'bsh-btn',
    `bsh-btn--${variant}`,
    `bsh-btn--${size}`,
    fullWidth ? 'bsh-btn--full' : '',
    glow && variant === 'primary' ? 'bsh-btn--glow' : '',
    loading ? 'is-loading' : '',
    'label-md',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <span className="bsh-btn__content">{children}</span>
      {loading ? (
        <span className="bsh-btn__spin" aria-hidden="true">
          <span className="bsh-spin" style={{ display: 'inline-block', inlineSize: '1em', blockSize: '1em', border: '2px solid currentColor', borderInlineEndColor: 'transparent', borderRadius: '9999px' }} />
        </span>
      ) : null}
    </button>
  );
};
