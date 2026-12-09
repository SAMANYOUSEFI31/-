import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import {
  MOTION_DURATION,
  backdropMotion,
  enterTransition,
  sheetMotion,
} from '../../motion/presets';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  isBusy?: boolean;
  /** When true, role=alertdialog and backdrop does not dismiss */
  alert?: boolean;
  titleId?: string;
  descriptionId?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  focusKey?: unknown;
  autoFocusFirst?: boolean;
  className?: string;
  panelClassName?: string;
  /** Show the grab handle on mobile sheet */
  showGrab?: boolean;
  children: React.ReactNode;
}

/**
 * Bottom Sheet for mobile-first overlays. On sm+ it still anchors to the bottom
 * of the viewport with a capped height — use Dialog for centered desktop modals.
 */
export const Sheet: React.FC<SheetProps> = ({
  open,
  onClose,
  isBusy = false,
  alert = false,
  titleId,
  descriptionId,
  initialFocusRef,
  focusKey,
  autoFocusFirst = true,
  className = '',
  panelClassName = '',
  showGrab = true,
  children,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const reduced = Boolean(shouldReduceMotion);
  useBodyScrollLock(open);

  const { containerRef, handleBackdropClick, stopDialogPropagation } =
    useModalAccessibility<HTMLDivElement>({
      isOpen: open,
      onClose,
      isBusy,
      initialFocusRef,
      focusKey,
      autoFocusFirst,
    });

  const panelMotion = sheetMotion(reduced);
  const scrimMotion = backdropMotion(reduced);

  const onOverlayClick = (e: React.MouseEvent) => {
    if (alert || isBusy) return;
    handleBackdropClick(e);
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="bushido-sheet-layer"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-end p-0 sm:p-4 pt-safe overscroll-contain modal-overlay-resilient ${className}`}
          dir="rtl"
          initial={scrimMotion.initial}
          animate={scrimMotion.animate}
          exit={scrimMotion.exit}
          transition={enterTransition(MOTION_DURATION.slow, reduced)}
          onClick={onOverlayClick}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 surface-backdrop-modal backdrop-blur-md pointer-events-none"
          />
          <motion.div
            ref={containerRef}
            role={alert ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            tabIndex={-1}
            className={`relative surface-z3 border-standard border-b-0 sm:border-b w-full max-w-lg max-h-[90dvh] shadow-subtle focus:outline-none modal-dialog-resilient flex flex-col overflow-hidden rounded-t-[var(--radius-modal)] sm:radius-modal ${panelClassName}`}
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={{
              duration: reduced ? MOTION_DURATION.none : MOTION_DURATION.slow,
              ease: reduced ? 'linear' : [0.16, 1, 0.3, 1],
            }}
            onClick={stopDialogPropagation}
          >
            {showGrab ? (
              <div
                className="mx-auto mt-2 mb-1 h-1 w-10 shrink-0 radius-capsule surface-z2 border-standard sm:hidden"
                aria-hidden="true"
              />
            ) : null}
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
