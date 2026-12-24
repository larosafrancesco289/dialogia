import { useEffect, useRef, type RefObject } from 'react';
import { shallow } from 'zustand/shallow';
import { AttachmentPreviewList } from '@/components/AttachmentPreviewList';
import { ModuleSlot } from '@/components/ModuleSlot';
import { LearnToolsNotice } from '@/components/chat/LearnToolsNotice';
import { ComposerActions } from '@/components/composer/ComposerActions';
import { ComposerInput } from '@/components/composer/ComposerInput';
import { ComposerLayout } from '@/components/composer/ComposerLayout';
import { useAttachmentIntake } from '@/components/composer/useAttachmentIntake';
import { useTurnOptions } from '@/components/composer/useTurnOptions';
import { TEXT_FILE_ACCEPT } from '@/lib/attachments/text';
import { NO_CHAT, readDraft, useDraft, writeDraft } from '@/lib/composer/drafts';
import { submitComposer, type ComposerSubmitResult } from '@/lib/composer/submit';
import { useAutogrowTextarea } from '@/lib/hooks/useAutogrowTextarea';
import type { KeyboardMetrics } from '@/lib/hooks/useKeyboardInsets';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { isModalOpen } from '@/lib/hooks/useModalFocus';
import { t } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { canSendWithModel } from '@/lib/services/auth';
import { useChatStore } from '@/lib/store';
import {
  selectCurrentChat,
  selectIsStreaming,
  selectIsWritingInOtherTab,
} from '@/lib/store/selectors';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';

const ACCEPTED_FILES = [
  'image/png,image/jpeg,image/webp,image/gif',
  'application/pdf',
  'audio/wav,audio/mpeg',
  TEXT_FILE_ACCEPT,
].join(',');

/** A third of the window, within reason: the field grows this tall before it scrolls. */
const maxFieldHeight = ({ viewportHeight }: KeyboardMetrics) =>
  Math.round(Math.min(320, Math.max(180, (viewportHeight || 720) * 0.35)));

/**
 * A desktop keeps focus through a reply, so the next message can be typed ahead (the
 * first message swaps the welcome composer for this one while the reply streams); a phone
 * drops its keyboard so the reply has the screen. An open dialog keeps focus even when it
 * mounted first.
 */
function useComposerFocus(
  field: RefObject<HTMLTextAreaElement>,
  isMobile: boolean,
  busy: boolean,
  scope: string,
) {
  useEffect(() => {
    if (isMobile) field.current?.blur();
    else if (!isModalOpen()) field.current?.focus({ preventScroll: true });
  }, [field, isMobile, busy, scope]);
}

/**
 * Sends the draft. It clears as the message leaves (`onLeave`), and comes back to the chat
 * it was for if the message never got out: that chat may no longer be the open one.
 */
async function sendDraft(
  scope: string,
  { modelId, command, onLeave }: { modelId?: string; command?: string; onLeave: () => void },
): Promise<ComposerSubmitResult | 'failed'> {
  const draft = readDraft(scope);
  const text = command ?? draft.text;
  const store = useChatStore.getState();
  const openScope = () => useChatStore.getState().selectedChatId ?? NO_CHAT;
  let sentFrom: string | undefined;
  let ranCommand = false;
  try {
    return await submitComposer(
      {
        chat: selectCurrentChat(store),
        models: store.models,
        nextOverrides: store.ui.overrides ?? {},
        updateChatSettings: store.updateChatSettings,
        setUI: store.setUI,
        setNotice: store.setNotice,
        newChat: store.newChat,
        sendMessage: store.sendUserMessage,
        canSend: () => canSendWithModel(modelId, useChatStore.setState, useChatStore.getState),
        defaultModelId: modelId,
      },
      {
        text,
        attachments: draft.attachments,
        onBeforeSend: () => {
          // A first message has just been given a chat of its own.
          sentFrom = openScope();
          writeDraft(scope, { text: '', attachments: [] });
          onLeave();
        },
        onCommandHandled: () => {
          ranCommand = true;
          writeDraft(scope, { text: '' });
        },
      },
    );
  } catch (error) {
    logger.warn('[composer] Not sent', error);
    if (ranCommand) {
      // What was typed while the setting was being saved is newer than the command.
      if (!readDraft(scope).text) writeDraft(scope, { text });
      store.setNotice(t('settings.saveFailed'));
      return 'failed';
    }
    // Before it left, the draft was never cleared: it is only said that nothing went.
    if (sentFrom !== undefined) writeDraft(sentFrom, { text, attachments: draft.attachments });
    const here = (sentFrom ?? scope) === openScope();
    store.setNotice(t(here ? 'composer.sendFailed' : 'composer.sendFailedElsewhere'));
    // In another chat by now, the person's focus is not this message's to take.
    return here ? 'failed' : 'noop';
  }
}

export function Composer({
  variant = 'sticky',
  keyboardMetrics,
}: {
  variant?: 'sticky' | 'hero';
  keyboardMetrics: KeyboardMetrics;
}) {
  const { scope, isStreaming, writingInOtherTab, setUI, setNotice, stop } = useChatStore(
    (s) => ({
      scope: s.selectedChatId ?? NO_CHAT,
      isStreaming: selectIsStreaming(s),
      writingInOtherTab: selectIsWritingInOtherTab(s),
      setUI: s.setUI,
      setNotice: s.setNotice,
      stop: s.stopStreaming,
    }),
    shallow,
  );
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [{ text, attachments }, changeDraft] = useDraft(scope);
  const options = useTurnOptions();
  const { canSee, canHear } = options;
  const files = useAttachmentIntake({ scope, canSee, canHear, onSkipped: setNotice });
  const maxHeight = maxFieldHeight(keyboardMetrics);
  useAutogrowTextarea(fieldRef, [text], maxHeight);
  useComposerFocus(fieldRef, isMobile, isStreaming, scope);

  const focusField = () => fieldRef.current?.focus({ preventScroll: true });

  // `command` is a slash command taken from the list, sent in place of the typed text.
  const send = async (command?: string) => {
    const outcome = await sendDraft(scope, {
      modelId: options.modelId,
      command,
      // On a phone the keyboard goes as the message does, so the reply has the screen.
      onLeave: () => (isMobile ? fieldRef.current?.blur() : focusField()),
    });
    if (outcome === 'command' || outcome === 'failed') focusField();
  };

  return (
    <ComposerLayout variant={variant} onDrop={files.onDrop}>
      {options.tutorEnabled && (
        <>
          <LearnToolsNotice />
          <ModuleSlot slot="composerNotice" />
        </>
      )}
      <AttachmentPreviewList
        attachments={attachments}
        onRemove={(id) =>
          changeDraft({ attachments: attachments.filter((attachment) => attachment.id !== id) })
        }
        // No field on a phone: focusing it would open the keyboard.
        fieldRef={isMobile ? undefined : fieldRef}
      />
      <input
        ref={files.fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        multiple
        className="hidden"
        onChange={(event) => void files.onPick(event.currentTarget)}
      />
      <div className="composer-row">
        <ComposerInput
          value={text}
          onChange={(next) => changeDraft({ text: next })}
          onSend={(command) => void send(command)}
          isStreaming={isStreaming || writingInOtherTab}
          textareaRef={fieldRef}
          maxHeight={maxHeight}
          models={options.models}
          onPaste={files.onPaste}
          onFocusChange={(composerFocused) => {
            // A phone's tab bar makes room for the keyboard.
            if (isMobile) setUI({ mobile: { composerFocused } });
          }}
        />
        <ComposerActions
          isStreaming={isStreaming}
          writingInOtherTab={writingInOtherTab}
          onStop={() => {
            stop();
            // Once the stop button, which had focus, has gone.
            if (!isMobile) setTimeout(focusField, 0);
          }}
          onSend={() => void send()}
          hasContent={!!text.trim() || attachments.length > 0}
          onAttach={files.openPicker}
          attachHint={files.hint}
          options={options}
        />
      </div>
    </ComposerLayout>
  );
}
