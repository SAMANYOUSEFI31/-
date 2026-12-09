import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import {
  MOTION_DURATION,
  backdropMotion,
  dialogMotion,
  enterTransition,
  exitTransition,
} from '../../motion/presets';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<DialogSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** When true, Escape and backdrop dismiss are blocked */
  isBusy?: boolean;
  /** alertdialog: destructive confirm — backdrop click does not close */
  alert?: boolean;
  size?: DialogSize;
  titleId?: string;
  descriptionId?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  focusKey?: unknown;
  autoFocusFirst?: boolean;
  className?: string;
  panelClassName?: string;
  children: React.ReactNode;
  /** Extra content rendered inside the portal layer but outside the panel (rare) */
  layerChildren?: React.ReactNode;
}

/**
 * Shared centered Dialog with enter/exit motion, focus trap, ESC, backdrop,
 * body scroll lock, and prefers-reduced-motion.
 */
export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  isBusy = false,
  alert = false,
  size = 'md',
  titleId,
  descriptionId,
  initialFocusRef,
  focusKey,
  autoFocusFirst = true,
  className = '',
  panelClassName = '',
  children,
  layerChildren,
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

  const panelMotion = dialogMotion(reduced);
  const scrimMotion = backdropMotion(reduced);

  const onOverlayClick = (e: React.MouseEvent) => {
    if (alert || isBusy) return;
    handleBackdropClick(e);
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="bushido-dialog-layer"
          className={`fixed inset-0 z-50 flex flex-col items-start sm:items-center justify-start sm:justify-center p-3 sm:p-4 pt-safe overscroll-contain overflow-y-auto modal-overlay-resilient ${className}`}
          dir="rtl"
          initial={scrimMotion.initial}
          animate={scrimMotion.animate}
          exit={scrimMotion.exit}
          transition={
            open
              ? enterTransition(MOTION_DURATION.slow, reduced)
              : exitTransition(MOTION_DURATION.fast, reduced)
          }
          onClick={onOverlayClick}
        >
          <div
            aria-hidden="true"
            className="fixed inset-0 surface-backdrop-modal backdrop-blur-md pointer-events-none"
          />
          <motion.div
            ref={containerRef}
            role={alert ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-busy={isBusy || undefined}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            tabIndex={-1}
            className={`relative surface-z3 border-standard radius-modal w-full ${SIZE_CLASS[size]} shadow-subtle my-auto focus:outline-none modal-dialog-resilient flex flex-col overflow-hidden ${panelClassName}`}
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={{
              duration: reduced ? MOTION_DURATION.none : MOTION_DURATION.slow,
              ease: reduced ? 'linear' : [0.16, 1, 0.3, 1],
            }}
            onClick={stopDialogPropagation}
          >
            {children}
          </motion.div>
          {layerChildren}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
