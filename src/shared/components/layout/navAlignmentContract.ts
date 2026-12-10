/**
 * Shared start-aligned icon+label contract for navigation (principles 1–2).
 *
 * Applied on NavbarNavRail (R-NAV-ALIGN). Single-line rail rows vertically
 * center icon + label with each other (`items-center`). Icons still form one
 * vertical start edge (`justify-start` / `text-start`) in RTL and LTR.
 * The 1lh icon box keeps the glyph optically inside the label's line box.
 */

/** Outer row: start edge + vertical center of icon with label (single-line nav). */
export const NAV_ITEM_ROW_CLASS =
  'inline-flex w-full items-center justify-start gap-2 text-start';

/** Icon box: exactly 1lh, glyph centered inside. */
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
