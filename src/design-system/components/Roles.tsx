import React from 'react';
import { ArrowRight, CheckCircle2, Circle, CircleMinus, X } from 'lucide-react';
import { Button } from './Button';

/**
 * ADR-039 role forms. Each role has exactly one look in the product; screens choose content,
 * order and placement, never the role's geometry, elevation, type or state colors. Geometry and
 * every breakpoint step live in src/design-system/patterns.css and the layout token family.
 */

function join(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

type HeadingLevel = 2 | 3;

export interface SectionHeaderProps {
  /** Id of the heading, for `aria-labelledby` on the section it names. */
  id: string;
  /** One neutral icon (20px). Section titles never carry a state color. */
  icon: React.ReactNode;
  title: React.ReactNode;
  level?: HeadingLevel;
  /** A counter or one action at the end edge. */
  trailing?: React.ReactNode;
  /** Only for long lists (more than one screen): the header sticks under the app chrome. */
  sticky?: boolean;
  className?: string;
}

/** Section header: icon + 16px bold title at the start, counter or one action at the end, 44px high. */
export const SectionHeader: React.FC<SectionHeaderProps> = ({ id, icon, title, level = 2, trailing, sticky = false, className }) => {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className={join('ds-section-header', className)} data-sticky={sticky || undefined}>
      <Heading id={id} className="ds-section-header__title">
        {icon}
        <span>{title}</span>
      </Heading>
      {trailing ? <div className="ds-section-header__trailing">{trailing}</div> : null}
    </div>
  );
};

export interface PageHeaderProps {
  /** Page title (h1). On a detail page, the item's name. */
  title: React.ReactNode;
  /** One short line under the title: a fact about the page or the item, never a tagline. */
  subtitle?: React.ReactNode;
  /** Detail pages: the way back to the list (one icon action at the start edge). */
  back?: { label: string; onBack: () => void; id?: string };
  /** At most one main action and one icon action, at the end edge. */
  actions?: React.ReactNode;
  id?: string;
  titleId?: string;
}

/**
 * Page header (ADR-039 §2, «سرتیتر صفحه»): the one top of every page that is not a status page.
 * Plain text on the page surface (no card, no icon chip: the navigation already names the tab),
 * like an installed app's title bar. Status pages (میدان، مسیر) lead with their hero instead.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, back, actions, id, titleId }) => (
  <header id={id} className="ds-page-header">
    {back ? (
      <Button variant="icon" id={back.id} onClick={back.onBack} aria-label={back.label} title={back.label}>
        <ArrowRight aria-hidden="true" />
      </Button>
    ) : null}
    <div className="ds-page-header__text">
      <h1 id={titleId} className="ds-page-title">{title}</h1>
      {subtitle ? <p className="ds-page-header__subtitle">{subtitle}</p> : null}
    </div>
    {actions ? <div className="ds-page-header__actions">{actions}</div> : null}
  </header>
);

export type StatusMarkState = 'done' | 'missed' | 'open';

/** The one done / missed / open sign for tiles and rows. Decorative: the control carries the state. */
export const StatusMark: React.FC<{ state: StatusMarkState }> = ({ state }) => {
  const Icon = state === 'done' ? CheckCircle2 : state === 'missed' ? CircleMinus : Circle;
  return <Icon aria-hidden="true" className="ds-status-mark" data-state={state} />;
};

/** Grid for check tiles: two columns, four once its own width allows (container query). */
/**
 * The group is the query container and its inner grid picks the columns: a container query
 * answers for an ancestor, never for the element itself, so the grid must sit inside it.
 */
export const CheckTileGroup: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...rest }) => (
  <div className={join('ds-check-tile-group', className)} {...rest}>
    <div className="ds-check-tile-grid">{children}</div>
  </div>
);

export interface CheckTileProps extends Omit<React.ComponentPropsWithRef<'button'>, 'children'> {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  /** Shown at full legibility but not actionable (sample preview), unlike `disabled`. */
  readOnly?: boolean;
}

/**
 * Check tile: icon chip, name, status mark; `aria-pressed` carries the state.
 * Done = success border and chip. No shadow, no extra badge.
 */
export const CheckTile: React.FC<CheckTileProps> = ({
  icon, label, checked, readOnly = false, className, type = 'button', disabled, ...rest
}) => (
  <button
    type={type}
    aria-pressed={checked}
    disabled={disabled || readOnly}
    data-readonly={readOnly || undefined}
    className={join('ds-check-tile focus-ring-tactical', className)}
    {...rest}
  >
    <span className="ds-check-tile__chip" aria-hidden="true">{icon}</span>
    <span className="ds-check-tile__label">{label}</span>
    <span className="ds-check-tile__mark"><StatusMark state={checked ? 'done' : 'open'} /></span>
  </button>
);

export interface HeroPanelProps {
  /** Accessible name of the panel. */
  label: string;
  /** Non-numeric, decorative cue (aria-hidden). */
  visual?: React.ReactNode;
  title: React.ReactNode;
  /** `success` for a standard day, `reward` for «روز پیشرو»; neutral otherwise. */
  intent?: 'neutral' | 'success' | 'reward';
  message: React.ReactNode;
  footer?: React.ReactNode;
  id?: string;
}

/** Page hero: one panel per screen with one status title, one message line and one visual. */
export const HeroPanel: React.FC<HeroPanelProps> = ({ label, visual, title, intent = 'neutral', message, footer, id }) => (
  <section id={id} aria-label={label} className="ds-hero">
    {visual ? <div className="ds-hero__visual" aria-hidden="true">{visual}</div> : null}
    <div className="ds-hero__body" role="status" aria-atomic="true">
      <h2 className="ds-hero__title" data-intent={intent}>{title}</h2>
      <p className="ds-hero__message">{message}</p>
    </div>
    {footer ? <div className="ds-hero__footer">{footer}</div> : null}
  </section>
);

/** One row of a list inside a card. The featured row is one surface step up, nothing else. */
export const ListRow: React.FC<React.LiHTMLAttributes<HTMLLIElement> & { featured?: boolean }> = ({
  featured = false, className, ...rest
}) => <li className={join('ds-list-row', featured && 'is-featured', className)} {...rest} />;

export const List: React.FC<React.HTMLAttributes<HTMLUListElement>> = ({ className, ...rest }) => (
  <ul className={join('ds-list', className)} {...rest} />
);

export interface DueCardProps {
  id: string;
  /** Id of the title, for aria-labelledby. */
  titleId: string;
  /** One neutral icon; a due card is an invitation, never an alarm color. */
  icon: React.ReactNode;
  title: React.ReactNode;
  /** One short neutral fact next to the title (e.g. a date or a count). */
  meta?: React.ReactNode;
  /** Body copy; give it an id through `descriptionId` when the card should describe itself. */
  description?: React.ReactNode;
  descriptionId?: string;
  /** «بعداً»: one icon action at the end edge. */
  dismiss?: { label: string; title?: string; onDismiss: () => void; id?: string };
  children?: React.ReactNode;
}

/**
 * Due card (ADR-039 «کارت سررسید»): the one form of every Battlefield due layer (missed day,
 * goal end, weekly review, season end). Neutral icon chip, 16px title, calm body, actions below.
 */
export const DueCard: React.FC<DueCardProps> = ({
  id, titleId, icon, title, meta, description, descriptionId, dismiss, children,
}) => (
  <section id={id} aria-labelledby={titleId} aria-describedby={descriptionId} className="ds-card ds-due-card" dir="rtl">
    <div className="ds-due-card__head">
      <span className="ds-due-card__chip" aria-hidden="true">{icon}</span>
      <div className="ds-due-card__text">
        <div className="ds-due-card__title-row">
          <h2 id={titleId} className="ds-due-card__title">{title}</h2>
          {meta ? <span className="ds-due-card__meta">{meta}</span> : null}
        </div>
        {description ? <div id={descriptionId} className="ds-due-card__body">{description}</div> : null}
      </div>
      {dismiss ? (
        <Button variant="icon" id={dismiss.id} onClick={dismiss.onDismiss} aria-label={dismiss.label} title={dismiss.title}>
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
    {children ? <div className="ds-due-card__content">{children}</div> : null}
  </section>
);
