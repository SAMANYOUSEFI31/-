/**
 * Shared start-aligned icon+label contract for navigation (principles 1–2).
 *
 * D1 ships the contract + static tests. Applying it to NavbarNavRail
 * (replacing per-item justify-center) is D2 / R-NAV-ALIGN.
 *
 * Icon sits in a one-line-height box, centered inside; the row aligns to
 * the inline-start edge so icons form one vertical line in RTL and LTR.
 */

/** Outer row: start-aligned, no per-item horizontal centering. */
export const NAV_ITEM_ROW_CLASS =
  'inline-flex w-full items-start justify-start gap-2 text-start';

/** First-line icon box: exactly 1lh tall, icon centered inside. */
export const NAV_ITEM_ICON_BOX_CLASS =
  'inline-flex h-[1lh] w-[1lh] shrink-0 items-center justify-center';

/** Label: natural wrap, no manual icon margin nudges. */
export const NAV_ITEM_LABEL_CLASS = 'min-w-0 flex-1 text-start leading-none';

/** Anti-patterns the alignment contract forbids on nav icon+label pairs. */
export const NAV_ICON_NUDGE_FORBIDDEN = [
  'mt-',
  'mb-',
  'ml-',
  'mr-',
  '-mt-',
  '-mb-',
  '-ml-',
  '-mr-',
] as const;
