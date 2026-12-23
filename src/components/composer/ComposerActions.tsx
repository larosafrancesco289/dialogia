import {
  ArrowUpIcon,
  BookmarkIcon,
  BookmarkSlashIcon,
  StopIcon,
  PaperClipIcon,
} from '@heroicons/react/24/outline';
import { ComposerModel } from '@/components/composer/ComposerModel';
import { ComposerToolLabel } from '@/components/composer/ComposerToolLabel';
import { ReasoningEffortControl } from '@/components/composer/ReasoningEffortControl';
import { SearchModeControl } from '@/components/composer/SearchModeControl';
import type { TurnOptions } from '@/components/composer/useTurnOptions';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useT } from '@/lib/i18n';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';

type ComposerActionsProps = {
  isStreaming: boolean;
  /**
   * Another tab is writing a reply in this chat. Sending here would interleave
   * a second turn with it, and this tab cannot stop it, so there is no button.
   */
  writingInOtherTab: boolean;
  onStop: () => void;
  onSend: () => void;
  hasContent: boolean;
  onAttach: () => void;
  attachHint: string;
  options: TurnOptions;
};

/** Named in both states: a bookmark alone does not say whether this chat is in memory or out. */
function MemorySwitch({ on, toggle }: { on: boolean; toggle: () => void }) {
  const t = useT();
  const Icon = on ? BookmarkIcon : BookmarkSlashIcon;
  return (
    <button
      type="button"
      className={`icon-button composer-btn-memory${on ? '' : ' is-active'}`}
      aria-pressed={!on}
      aria-label={t('composer.memory.label')}
      title={t(on ? 'composer.memory.on' : 'composer.memory.off')}
      onClick={toggle}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <ComposerToolLabel text={t(on ? 'nav.memory' : 'composer.memory.offLabel')} />
    </button>
  );
}

export function ComposerActions({
  isStreaming,
  writingInOtherTab,
  onStop,
  onSend,
  hasContent,
  onAttach,
  attachHint,
  options: { search, memory, thinking, tutorEnabled },
}: ComposerActionsProps) {
  const t = useT();
  // A phone names the model in its header, under the chat's title.
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const idle = !isStreaming && !writingInOtherTab;

  return (
    <div className="composer-tools">
      {idle && (
        <div className="composer-tools__left composer-tools--swap">
          <button
            type="button"
            className="icon-button composer-btn-attach"
            aria-label={t('composer.attach')}
            title={attachHint}
            onClick={onAttach}
          >
            <PaperClipIcon className="h-4 w-4" />
          </button>

          {/* The controls' wrappers are not positioned: their menus anchor to
              the composer itself, so they open above the whole composer
              instead of over the words. */}
          <SearchModeControl
            searchEnabled={search.enabled}
            searchProvider={search.provider}
            toggleSearch={search.toggle}
            selectSearchMode={search.select}
            endpoint={search.endpoint}
          />

          {memory && <MemorySwitch on={memory.on} toggle={memory.toggle} />}

          {thinking && (
            <ReasoningEffortControl
              availableEfforts={thinking.efforts}
              defaultEffort={thinking.default}
              currentEffort={thinking.current}
              onSelectEffort={thinking.select}
            />
          )}
        </div>
      )}
      {writingInOtherTab && (
        <div className="composer-tools--swap" role="status">
          <span className="composer-tools__status">{t('composer.writingElsewhere')}</span>
        </div>
      )}

      {/* Who it goes to stays put while a reply is written: only what is around it changes. */}
      <div className="composer-tools__right">
        {!isMobile && <ComposerModel tutorEnabled={tutorEnabled} />}
        {isStreaming ? (
          <button
            key="stop"
            type="button"
            className="composer-btn-stop composer-tools--swap"
            onClick={onStop}
            aria-label={t('composer.stop')}
            title={t('composer.stop')}
          >
            <StopIcon className="h-4 w-4" />
          </button>
        ) : writingInOtherTab ? null : (
          <button
            key="send"
            type="button"
            className={`composer-btn-send composer-tools--swap ${hasContent ? 'has-content' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onSend}
            aria-label={t('composer.sendLabel')}
            title={t('composer.send')}
            disabled={!hasContent}
          >
            <ArrowUpIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
