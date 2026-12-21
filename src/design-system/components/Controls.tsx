import React from 'react';
import { actionClass, type ButtonVariant } from './Button';

/**
 * Product controls (ADR-036): thin bridges over the contract classes in src/styles/tokens.css.
 * Every page uses these instead of writing `option-contract`, `row-contract`, `card-link-contract`
 * or `field-contract` by hand, so a contract change is one edit and the guard can ban the raw class.
 */
function join(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(' ');
}

type ButtonAttrs = React.ComponentPropsWithRef<'button'>;

/** Pick-one / pick-many control. State comes from aria-pressed | aria-checked | aria-current | aria-selected. */
export const OptionButton: React.FC<ButtonAttrs & { layout?: 'chip' | 'tile' | 'day' | 'tab' }> = ({
  layout = 'chip', className, type = 'button', ...rest
}) => (
  <button type={type} className={join('option-contract focus-ring-tactical', `ds-option-${layout}`, className)} {...rest} />
);

/** Full-width list row that acts as a button. */
export const RowButton: React.FC<ButtonAttrs & { layout?: 'row' | 'item' | 'detail' | 'inline' | 'menu'; tone?: 'default' | 'danger' }> = ({
  layout = 'row', tone, className, type = 'button', ...rest
}) => (
  <button type={type} className={join('row-contract focus-ring-tactical', `ds-row-${layout}`, tone === 'danger' && 'text-danger', className)} {...rest} />
);

/** Card-shaped button (opens a detail or a sheet). */
export const CardButton: React.FC<ButtonAttrs & { nested?: boolean }> = ({ nested, className, type = 'button', ...rest }) => (
  <button type={type} className={join('card-link-contract focus-ring-tactical', nested && 'is-nested', className)} {...rest} />
);

/** Text field: 16px text (no iOS zoom), DS height, focus ring. */
export const TextField: React.FC<React.ComponentPropsWithRef<'input'>> = ({ className, ...rest }) => (
  <input className={join('field-contract', className)} {...rest} />
);

export const TextArea: React.FC<React.ComponentPropsWithRef<'textarea'>> = ({ className, ...rest }) => (
  <textarea className={join('field-contract', className)} {...rest} />
);

export const SelectField: React.FC<React.ComponentPropsWithRef<'select'>> = ({ className, ...rest }) => (
  <select className={join('field-contract', className)} {...rest} />
);

/** Link that looks like a button (external help, mailto). Same variants as Button. */
export const ButtonLink: React.FC<React.ComponentPropsWithRef<'a'> & { variant?: ButtonVariant }> = ({
  variant = 'secondary',
  className,
  ...rest
}) => <a className={actionClass(variant, className)} {...rest} />;
