import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDismissOnOutside } from '@/lib/hooks/useDismissOnOutside';
import { useMenuKeyboard } from '@/lib/hooks/useMenuKeyboard';

const EDGE = 8;
const GAP = 4;

type AnchoredMenuProps = {
  /** The button that opened it: it stands beside this, and a press on this is not a press away. */
  anchor: HTMLElement;
  label: string;
  width: number;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A row's menu: its right edge on the button's, under it if there is room, else over it.
 * Mounted while open. Arrows move, Escape and Tab hand focus back to the button.
 */
export function AnchoredMenu({ anchor, label, width, onClose, children }: AnchoredMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(anchor);
  anchorRef.current = anchor;
  // Where the button stood when it was pressed: its row may since have been drawn anew.
  const [beside] = useState(() => anchor.getBoundingClientRect());
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const onKeyDown = useMenuKeyboard({ open: true, menuRef, onClose, triggerRef: anchorRef });

  // Placed again when what it holds changes, and with it its height.
  useLayoutEffect(() => {
    const height = menuRef.current?.offsetHeight ?? 0;
    const left = Math.max(EDGE, Math.min(beside.right - width, window.innerWidth - width - EDGE));
    const below = beside.bottom + GAP;
    const fits = below + height <= window.innerHeight - EDGE;
    const top = Math.max(EDGE, fits ? below : beside.top - height - GAP);
    setPosition((at) => (at.left === left && at.top === top ? at : { left, top }));
  }, [beside, width, children]);

  useDismissOnOutside({
    open: true,
    insideRefs: [menuRef, anchorRef],
    onOutsidePress: () => {
      // Clicking away keeps a folder name being typed, as every rename in
      // the app does: the field's blur creates it (an empty one cancels).
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && menuRef.current?.contains(active)) active.blur();
      onClose();
    },
  });

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      className="popover fixed z-[90] p-1"
      style={{ ...position, width }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}

/** One thing a menu can do: its picture, and its name. */
export function MenuAction({
  icon,
  danger = false,
  onClick,
  children,
}: {
  icon: ReactNode;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`menu-item menu-action${danger ? ' is-danger' : ''}`}
      onClick={onClick}
    >
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}
