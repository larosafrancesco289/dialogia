import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDownIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { formatModelLabel } from '@/lib/models';
import { useAvailableModels, useCuratedModels } from '@/lib/hooks/useModelCatalog';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { isBuiltInEndpointId } from '@/lib/transport/endpoints';
import {
  buildModelSearchResult,
  buildModelSearchResults,
  normalizeModelQuery,
  splitModelQuery,
  type ModelSearchResult,
} from '@/lib/models/search';
import { PortalDropdown } from '@/components/PortalDropdown';
import { ModelRowContent } from '@/components/model-picker/ModelRow';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  unlistedModelName,
  useModelPickerController,
} from '@/components/model-picker/useModelPickerController';
import { useReturnFocus } from '@/lib/hooks/useModalFocus';
import { tabbableIn, trapTarget } from '@/lib/ui/focus';
import { useChatStore } from '@/lib/store';
import { useAnyModelOffered } from '@/lib/hooks/useProviderKeys';
import { CONNECT_FIELD_SELECTOR } from '@/components/connect/ConnectForm';
import { useT } from '@/lib/i18n';

export type ModelPickerVariant = 'auto' | 'sheet';

export type ModelPickerTriggerProps = {
  label: string;
  tooltip: string;
  isOpen: boolean;
  onClick: () => void;
};

/** One row of the picker: what it shows, and whether it can be removed from favorites. */
type PickerRow = {
  id: string;
  name: string;
  note?: string;
  result?: ModelSearchResult;
  removable?: boolean;
};

type PickerSection = { title: string; rows: PickerRow[] };

const POPOVER_WIDTH = 440;
const POPOVER_HEIGHT = 560;
/** Enough rows to choose from: with this much room below the trigger, it opens downward. */
const COMFORTABLE_HEIGHT = 340;

type PopoverPlace = { left: number; maxHeight: number; top?: number; bottom?: number };

/** Its right edge on the trigger's, below it if there is room, else on the roomier side. */
function placeBeside(trigger: DOMRect): PopoverPlace {
  const left = Math.max(
    12,
    Math.min(trigger.right - POPOVER_WIDTH, window.innerWidth - POPOVER_WIDTH - 12),
  );
  const below = window.innerHeight - trigger.bottom - 18;
  const above = trigger.top - 18;
  return below >= COMFORTABLE_HEIGHT || below >= above
    ? { left, top: trigger.bottom + 6, maxHeight: Math.min(POPOVER_HEIGHT, below) }
    : {
        left,
        bottom: window.innerHeight - trigger.top + 6,
        maxHeight: Math.min(POPOVER_HEIGHT, above),
      };
}

const optionId = (index: number) => `model-picker-option-${index}`;

/**
 * The model picker: a popover beside the model's name (a sheet on phones).
 * Recommended picks and favorites sit as quiet rows; typing searches the
 * whole catalogue in place. Choosing a model the list does not hold yet also
 * adds it to the favorites, so it is there next time; a model on the user's
 * own server is always listed already, under its server.
 */
export function ModelPicker({
  className = '',
  renderTrigger,
}: {
  variant?: ModelPickerVariant;
  className?: string;
  /** Custom trigger renderer. If not provided, uses default button. */
  renderTrigger?: (props: ModelPickerTriggerProps) => React.ReactNode;
}) {
  const {
    current,
    selectedIds,
    setModels,
    toggleFavoriteModel,
    favoriteModelIds,
    modelMap,
    zdrModelIds,
    zdrProviderIds,
    currentUnavailable,
  } = useModelPickerController();
  const curatedModels = useCuratedModels();
  const availableModels = useAvailableModels();
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);

  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [place, setPlace] = useState<PopoverPlace | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const zdrOpts = useMemo(() => ({ zdrModelIds, zdrProviderIds }), [zdrModelIds, zdrProviderIds]);
  const selectedId = selectedIds[0];

  const describe = useCallback(
    (id: string, name?: string): PickerRow => {
      const meta = modelMap.get(id);
      return {
        id,
        name: formatModelLabel({
          model: meta,
          fallbackId: id,
          fallbackName: name ?? unlistedModelName(id),
        }),
        result: meta ? buildModelSearchResult(meta, zdrOpts) : undefined,
      };
    },
    [modelMap, zdrOpts],
  );

  const queryWords = useMemo(() => splitModelQuery(normalizeModelQuery(query)), [query]);

  const sections = useMemo<PickerSection[]>(() => {
    if (queryWords.length) {
      const results = buildModelSearchResults(availableModels, queryWords, {
        maxResults: 60,
        ...zdrOpts,
      });
      return [
        {
          title: t('picker.results'),
          rows: results.map((result) => ({ id: result.id, name: result.displayName, result })),
        },
      ];
    }
    const curatedIds = new Set(curatedModels.map((m) => m.id));
    const recommended = curatedModels.map((model) => ({
      ...describe(model.id, model.name),
      name: model.name,
      note: model.description,
    }));
    const favorites = favoriteModelIds
      .filter((id) => !curatedIds.has(id))
      .map((id) => ({ ...describe(id), removable: true }));
    const shown = new Set([...curatedIds, ...favoriteModelIds]);
    // Models from the user's own servers are few and chosen on purpose: list
    // them outright instead of making the user search for them.
    const ownServer = availableModels
      .filter((model) => model.endpointId && !isBuiltInEndpointId(model.endpointId))
      .filter((model) => !shown.has(model.id))
      .map((model) => ({
        id: model.id,
        name: formatModelLabel({ model, fallbackId: model.id }),
        note: model.providerDisplay,
        result: buildModelSearchResult(model, zdrOpts),
      }));
    return [
      { title: t('picker.recommended'), rows: recommended },
      { title: t('picker.favorites'), rows: favorites },
      { title: t('picker.servers'), rows: ownServer },
    ].filter((section) => section.rows.length > 0);
  }, [queryWords, availableModels, zdrOpts, curatedModels, favoriteModelIds, describe, t]);

  const flatRows = useMemo(() => sections.flatMap((section) => section.rows), [sections]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  // With nothing to choose from, the way forward is connecting: on the
  // welcome page its box is already asking, elsewhere the setup sheet asks.
  const setUI = useChatStore((s) => s.setUI);
  const connect = () => {
    close();
    const field = document.querySelector<HTMLElement>(CONNECT_FIELD_SELECTOR);
    if (field) field.focus();
    else setUI({ setupOpen: true });
  };

  // Closing (Escape, a pick, a click away) hands focus back to the trigger
  // when it was in the popover. On phones the sheet does this itself.
  const returnFocus = useReturnFocus(open && !isMobile, {
    containerRef: panelRef,
    fallback: () => wrapRef.current?.querySelector('button'),
  });

  const choose = useCallback(
    (row: PickerRow) => {
      const endpointId = modelMap.get(row.id)?.endpointId;
      const ownServer = !!endpointId && !isBuiltInEndpointId(endpointId);
      const known =
        ownServer ||
        favoriteModelIds.includes(row.id) ||
        curatedModels.some((m) => m.id === row.id);
      if (!known) toggleFavoriteModel(row.id);
      setModels([row.id]);
      close();
    },
    [modelMap, favoriteModelIds, curatedModels, toggleFavoriteModel, setModels, close],
  );

  // Beside the trigger, on the side with room; phones get a bottom sheet instead.
  useLayoutEffect(() => {
    if (!open || isMobile) return;
    const measure = () => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) setPlace(placeBeside(rect));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(
      Math.max(
        0,
        flatRows.findIndex((row) => row.id === selectedId),
      ),
    );
    // On a phone the keyboard would cover half the list before you have seen
    // it; the search is a tap away instead.
    if (isMobile) return;
    const tid = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    return () => window.clearTimeout(tid);
    // Only when opening: typing moves the highlight to the first result below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
    // New results start at the top, under their heading.
    listRef.current?.scrollTo({ top: 0 });
  }, [query]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    // A section's first row brings its heading with it, rather than half under the search.
    const first = node?.previousElementSibling?.classList.contains('model-picker__heading');
    (first ? node?.parentElement : node)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Tabbing out of the popover closes it, as it would leave it stranded
    // over the page; from the trigger, the browser's Tab carries on.
    if (event.key === 'Tab' && !isMobile && panelRef.current) {
      const panel = panelRef.current;
      const active = document.activeElement as HTMLElement | null;
      if (trapTarget(tabbableIn(panel), active, event.shiftKey, true) !== null) {
        returnFocus();
        close();
      }
      return;
    }
    if (!flatRows.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % flatRows.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (i - 1 + flatRows.length) % flatRows.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = flatRows[activeIndex];
      if (row) choose(row);
    }
  };

  // With no provider that has a model to offer, there is no model to name yet,
  // only one to connect.
  const modelOffered = useAnyModelOffered() !== false;
  const label = !modelOffered
    ? t('setup.title')
    : current
      ? formatModelLabel({
          model: modelMap.get(current.id),
          fallbackId: current.id,
          fallbackName: current.name,
          among: availableModels,
        })
      : t('picker.choose');

  const triggerProps: ModelPickerTriggerProps = {
    label,
    // Only what the label cannot say: a tooltip repeating it is noise.
    tooltip: currentUnavailable ? t('picker.unavailableZdr', { model: label }) : '',
    isOpen: open,
    onClick: () => (!modelOffered ? connect() : open ? close() : setOpen(true)),
  };

  let index = -1;
  const panel = (
    <div
      ref={panelRef}
      className={
        isMobile
          ? 'model-picker model-picker--sheet'
          : `model-picker popover${place?.bottom === undefined ? '' : ' popover--up'}`
      }
      style={isMobile || !place ? undefined : place}
      role={isMobile ? undefined : 'dialog'}
      aria-label={isMobile ? undefined : t('picker.choose')}
      onKeyDown={onKeyDown}
    >
      <div className="model-picker__search">
        <MagnifyingGlassIcon className="model-picker__search-icon" />
        <input
          ref={inputRef}
          className="model-picker__input"
          placeholder={t('picker.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          role="combobox"
          aria-label={t('picker.search')}
          aria-expanded="true"
          aria-controls="model-picker-list"
          aria-autocomplete="list"
          aria-activedescendant={flatRows[activeIndex] ? optionId(activeIndex) : undefined}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {/* Outside the listbox, which may hold only options. */}
      {flatRows.length === 0 && !queryWords.length && (
        <div className="model-picker__empty">
          <p className="m-0">{t('picker.empty')}</p>
          <button type="button" className="btn btn-sm mt-3" onClick={connect}>
            {t('setup.title')}
          </button>
        </div>
      )}
      <div ref={listRef} id="model-picker-list" className="model-picker__list" role="listbox">
        {flatRows.length === 0 && queryWords.length > 0 && (
          <p className="model-picker__empty">{t('picker.noMatch')}</p>
        )}
        {sections
          .filter((section) => section.rows.length > 0)
          .map((section) => (
            <div key={section.title} className="model-picker__section">
              <div className="model-picker__heading">{section.title}</div>
              {section.rows.map((row) => {
                index += 1;
                const rowIndex = index;
                const isSelected = row.id === selectedId;
                return (
                  <div
                    key={row.id}
                    id={optionId(rowIndex)}
                    data-index={rowIndex}
                    role="option"
                    aria-selected={rowIndex === activeIndex}
                    className={`model-row${rowIndex === activeIndex ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                    onClick={() => choose(row)}
                    onMouseMove={() => setActiveIndex(rowIndex)}
                  >
                    <ModelRowContent
                      name={row.name}
                      words={queryWords}
                      note={row.note}
                      result={row.result}
                    />
                    {isSelected && <span className="sr-only">{t('picker.inUse')}</span>}
                    {/* The rubric tick marks the model in use; the removable
                        favourite keeps its button while it is not in use. */}
                    {!isSelected && row.removable ? (
                      <button
                        type="button"
                        className="icon-button icon-button--sm model-row__remove"
                        title={t('picker.removeFavorite')}
                        aria-label={t('picker.removeFavoriteNamed', { model: row.name })}
                        onClick={(event) => {
                          event.stopPropagation();
                          // The button goes with its row; keep focus in the picker.
                          const surface = isMobile
                            ? panelRef.current?.closest<HTMLElement>('[role="dialog"]')
                            : inputRef.current;
                          surface?.focus({ preventScroll: true });
                          toggleFavoriteModel(row.id);
                        }}
                      >
                        <XMarkIcon />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${className}`.trim()}>
      {renderTrigger ? (
        renderTrigger(triggerProps)
      ) : (
        <button
          type="button"
          className="model-picker-trigger"
          aria-haspopup="dialog"
          aria-expanded={open}
          title={triggerProps.tooltip || undefined}
          onClick={triggerProps.onClick}
        >
          <span className="model-picker-trigger__name truncate">{label}</span>
          <ChevronDownIcon className="model-picker-trigger__chevron h-4 w-4 shrink-0" />
        </button>
      )}

      {isMobile ? (
        <BottomSheet open={open} label={t('picker.choose')} onClose={close}>
          {panel}
        </BottomSheet>
      ) : (
        <PortalDropdown
          open={open}
          onClose={close}
          contentRef={panelRef}
          ignoreOutsideRefs={[wrapRef]}
        >
          <div className="fixed inset-0 z-[90] pointer-events-none">
            <div className="pointer-events-auto">{panel}</div>
          </div>
        </PortalDropdown>
      )}
    </div>
  );
}
