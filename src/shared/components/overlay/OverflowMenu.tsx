import React, { useEffect, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { pushModal, removeModal, isModalTopmost } from '../../hooks/modalStack';

import { Button, RowButton } from '../../../design-system';
/**
 * Row overflow actions «⋯» (ADR-033, ds-gaps §7). A real menu: role="menu" / "menuitem",
 * focus moves into the menu, ArrowUp/ArrowDown/Home/End move, Escape closes and returns focus,
 * outside press closes. It joins the modal stack, so Escape inside a dialog closes only the menu.
 * 1–3 secondary actions per row; the primary action of a row never hides here.
 */
export interface OverflowMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  ariaLabel?: string;
  testId?: string;
  tone?: 'default' | 'danger';
}

export interface OverflowMenuProps {
  /** Accessible name of the trigger, e.g. «منوی عادت هدف». */
  label: string;
  items: OverflowMenuItem[];
  triggerTestId?: string;
  /**
   * `auto` (default) opens upward when the trigger sits in the lower part of the viewport, so the
   * menu never hides under the bottom navigation or runs off the screen.
   */
  placement?: 'auto' | 'above' | 'below';
  className?: string;
}

export function OverflowMenu({ label, items, triggerTestId, placement = 'auto', className = '' }: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const [opensAbove, setOpensAbove] = useState(placement === 'above');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const token = Symbol('overflow-menu');
    pushModal(token);
    const focusItem = (i: number) => {
      const els = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
      if (!els || els.length === 0) return;
      els[(i + els.length) % els.length].focus();
    };
    focusItem(0);
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!isModalTopmost(token)) return;
      const els = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
      const at = els.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusItem(at + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusItem(at - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        focusItem(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        focusItem(els.length - 1);
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      removeModal(token);
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className={`relative ${className}`.trim()}>
      <Button variant="icon"
        ref={triggerRef}
        type="button"
        data-testid={triggerTestId}
        onClick={(e) => {
          e.stopPropagation();
          if (!open && placement === 'auto' && triggerRef.current) {
            const { bottom } = triggerRef.current.getBoundingClientRect();
            setOpensAbove(bottom > window.innerHeight * 0.6);
          } else if (placement !== 'auto') {
            setOpensAbove(placement === 'above');
          }
          setOpen((v) => !v);
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
      >
        <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
      </Button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className={`absolute ${opensAbove ? 'bottom-full mb-1' : 'top-full mt-1'} end-0 z-20 min-w-40 ds-menu`}
        >
          {items.map((item) => (
            <RowButton
              layout="menu"
              tone={item.tone}
              key={item.id}
              type="button"
              role="menuitem"
              data-testid={item.testId}
              aria-label={item.ariaLabel}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                triggerRef.current?.focus();
                item.onSelect();
              }}
            >
              {item.label}
            </RowButton>
          ))}
        </div>
      ) : null}
    </div>
  );
}
