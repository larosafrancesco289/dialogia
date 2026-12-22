import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { shallow } from 'zustand/shallow';
import { useTranscript } from '@/components/message/transcript';
import { BottomSheet, SheetItem } from '@/components/ui/BottomSheet';
import { useDismissOnOutside } from '@/lib/hooks/useDismissOnOutside';
import { useMenuKeyboard } from '@/lib/hooks/useMenuKeyboard';
import { useCuratedModels, useDefaultModelId } from '@/lib/hooks/useModelCatalog';
import { useT } from '@/lib/i18n';
import { findModelById, formatModelLabel, repliesInText } from '@/lib/models';
import { useChatStore } from '@/lib/store';
import { cn } from '@/lib/ui/cn';
import { focusComposer } from '@/lib/ui/focus';
import { placeMenu, type MenuPlacement } from '@/lib/ui/menuPlacement';

type MenuProps = {
  onChoose: (modelId: string) => void;
  /** The model that wrote the shown reply: the one "same model" means. */
  replyModelId?: string;
};

/**
 * The models a reply can be tried again with: its own, the chat's, the curated picks
 * and the favourites. Worked out from every model the providers serve, so only a menu
 * that is open asks.
 */
function useRegenerateOptions(replyModelId?: string) {
  const { chat, models } = useTranscript();
  const favorites = useChatStore((s) => s.favoriteModelIds, shallow);
  const curated = useCuratedModels();
  const defaultModelId = useDefaultModelId();
  return useMemo(() => {
    const chatModelId = chat.settings.modelId || curated[0]?.id || defaultModelId;
    const sameId = replyModelId || chatModelId;
    // Image generators are left out: this is a text reply being tried again.
    const others = [...curated.map((model) => model.id), ...(favorites ?? [])].filter((id) =>
      repliesInText(findModelById(models, id)),
    );
    return [...new Set([sameId, chatModelId, ...others])].map((id) => ({
      id,
      isSame: id === sameId,
      label: formatModelLabel({
        model: findModelById(models, id),
        fallbackId: id,
        fallbackName: id,
        among: models,
      }),
    }));
  }, [chat.settings.modelId, curated, defaultModelId, favorites, models, replyModelId]);
}

function OptionLabel({ label, isSame }: { label: string; isSame: boolean }) {
  const t = useT();
  return (
    <span className="flex items-baseline justify-between gap-3">
      <span className="truncate">{label}</span>
      {isSame && <span className="text-xs text-fg-muted">{t('regenerate.sameModel')}</span>}
    </span>
  );
}

/** A phone's menus are all the one bottom sheet; these are its rows. */
function SheetOptions({ onChoose, replyModelId }: MenuProps) {
  return (
    <>
      {useRegenerateOptions(replyModelId).map(({ id, ...option }) => (
        <SheetItem key={id} onClick={() => onChoose(id)}>
          <OptionLabel {...option} />
        </SheetItem>
      ))}
    </>
  );
}

/** Keeps the menu beside its button while the page scrolls or the window changes. */
function useMenuPlacement(
  button: RefObject<HTMLElement>,
  menu: RefObject<HTMLElement>,
): MenuPlacement | undefined {
  const [placement, setPlacement] = useState<MenuPlacement>();
  useLayoutEffect(() => {
    const place = () => {
      if (!button.current || !menu.current) return;
      setPlacement(
        placeMenu(
          button.current.getBoundingClientRect(),
          { width: menu.current.offsetWidth, height: menu.current.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    };
    place();
    // Capture: the message list scrolls, not the window, and scroll does not bubble.
    window.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', place, { passive: true });
    return () => {
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
    };
  }, [button, menu]);
  return placement;
}

function Popover({
  onChoose,
  replyModelId,
  buttonRef,
  onClose,
}: MenuProps & { buttonRef: RefObject<HTMLButtonElement>; onClose: () => void }) {
  const t = useT();
  const menuRef = useRef<HTMLDivElement>(null);
  const options = useRegenerateOptions(replyModelId);
  const placement = useMenuPlacement(buttonRef, menuRef);
  // Focus on the first model, arrows between them, Escape back to the button.
  const onKeyDown = useMenuKeyboard({ open: true, menuRef, onClose, triggerRef: buttonRef });
  useDismissOnOutside({ open: true, insideRefs: [buttonRef, menuRef], onOutsidePress: onClose });
  return createPortal(
    <div
      ref={menuRef}
      className={cn('popover fixed p-1 w-60', placement?.side === 'above' && 'popover--up')}
      style={{ zIndex: 80, left: placement?.left ?? 0, top: placement?.top ?? 0 }}
      role="menu"
      aria-label={t('regenerate.withAnother')}
      onKeyDown={onKeyDown}
    >
      <div className="menu-heading">{t('regenerate.with')}</div>
      {options.map(({ id, ...option }) => (
        <button
          key={id}
          type="button"
          role="menuitem"
          className="menu-item w-full text-left text-sm"
          onClick={() => {
            onChoose(id);
            // The new reply takes this footer, and the button focus would return
            // to, off the page: go to the composer, as after sending.
            focusComposer();
          }}
        >
          <OptionLabel {...option} />
        </button>
      ))}
    </div>,
    document.body,
  );
}

export function RegenerateMenu({
  onChoose,
  replyModelId,
  disabled,
}: MenuProps & { disabled: boolean }) {
  const t = useT();
  const { isMobile } = useTranscript();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const choose = (modelId: string) => {
    close();
    onChoose(modelId);
  };
  return (
    <div className="inline-flex">
      <button
        ref={buttonRef}
        type="button"
        className="icon-button icon-button--sm"
        aria-label={t('message.tryAgain')}
        title={t('message.tryAgain')}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <ArrowPathIcon className="h-4 w-4" />
      </button>
      {isMobile ? (
        <BottomSheet
          open={open}
          label={t('regenerate.with')}
          title={t('regenerate.with')}
          onClose={close}
        >
          <SheetOptions onChoose={choose} replyModelId={replyModelId} />
        </BottomSheet>
      ) : (
        open && (
          <Popover
            onChoose={choose}
            replyModelId={replyModelId}
            buttonRef={buttonRef}
            onClose={close}
          />
        )
      )}
    </div>
  );
}
