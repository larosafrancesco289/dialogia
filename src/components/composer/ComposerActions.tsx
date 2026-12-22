import {
  ArrowUpIcon,
  BookmarkIcon,
  BookmarkSlashIcon,
  StopIcon,
  PaperClipIcon,
} from '@heroicons/react/24/outline';
import { ComposerToolLabel } from '@/components/composer/ComposerToolLabel';
import { ReasoningEffortControl } from '@/components/composer/ReasoningEffortControl';
import { SearchModeControl } from '@/components/composer/SearchModeControl';
import type { TurnOptions } from '@/components/composer/useTurnOptions';
import { useT } from '@/lib/i18n';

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

export function ComposerActions({
  isStreaming,
  writingInOtherTab,
  onStop,
  onSend,
  hasContent,
  onAttach,
  attachHint,
  options: { search, memory, thinking },
}: ComposerActionsProps) {
  const t = useT();
  if (isStreaming) {
    return (
      <div className="composer-tools composer-tools--swap">
        <button
          type="button"
          className="composer-btn-stop"
          onClick={onStop}
          aria-label={t('composer.stop')}
          title={t('composer.stop')}
        >
          <StopIcon className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (writingInOtherTab) {
    return (
      <div className="composer-tools composer-tools--swap" role="status">
        <span className="composer-tools__status">{t('composer.writingElsewhere')}</span>
      </div>
    );
  }

  return (
    <div className="composer-tools composer-tools--swap">
      <div className="composer-tools__left">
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

        {/* On is the usual state and stays quiet; a chat kept out of memory says so,
            in ink, with the bookmark struck through. */}
        {memory && (
          <button
            type="button"
            className={`icon-button composer-btn-memory${memory.on ? '' : ' is-active'}`}
            aria-pressed={!memory.on}
            aria-label={t('composer.memory.label')}
            title={t(memory.on ? 'composer.memory.on' : 'composer.memory.off')}
            onClick={memory.toggle}
          >
            {memory.on ? (
              <BookmarkIcon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <BookmarkSlashIcon className="h-4 w-4" aria-hidden="true" />
            )}
            <ComposerToolLabel text={memory.on ? null : t('composer.memory.offLabel')} />
          </button>
        )}

        {thinking && (
          <ReasoningEffortControl
            availableEfforts={thinking.efforts}
            defaultEffort={thinking.default}
            currentEffort={thinking.current}
            onSelectEffort={thinking.select}
          />
        )}
      </div>

      <button
        type="button"
        className={`composer-btn-send ${hasContent ? 'has-content' : ''}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onSend}
        aria-label={t('composer.sendLabel')}
        title={t('composer.send')}
        disabled={!hasContent}
      >
        <ArrowUpIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
