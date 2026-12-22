import { useLayoutEffect, useRef, useState } from 'react';
import { MessageEditBar } from '@/components/message/MessageActions';
import { useTranscript } from '@/components/message/transcript';
import { useAutogrowTextarea } from '@/lib/hooks/useAutogrowTextarea';
import { useT } from '@/lib/i18n';
import type { Message } from '@/lib/types';
import { cn } from '@/lib/ui/cn';
import { isComposing } from '@/lib/ui/composing';

/** As much of the window as the field takes before it scrolls. */
const MAX_HEIGHT_RATIO = 0.55;

/**
 * A message's words, open to change. It holds the draft itself, so typing re-renders
 * the field and nothing around it.
 */
export function MessageEditor({ message }: { message: Message }) {
  const t = useT();
  const { actions } = useTranscript();
  const [draft, setDraft] = useState(message.content);
  const mine = message.role === 'user';
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useAutogrowTextarea(fieldRef, [draft], window.innerHeight * MAX_HEIGHT_RATIO);
  // Most edits add to the end; the browser would start at the beginning.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    field?.setSelectionRange(field.value.length, field.value.length);
  }, []);
  const save = () => actions.saveEdit(message.id, draft);
  return (
    <>
      <textarea
        ref={fieldRef}
        className={cn('message-edit-textarea', mine && 'message-edit-textarea--user')}
        rows={2}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (isComposing(event.nativeEvent)) return;
          const saves = (event.metaKey || event.ctrlKey) && event.key === 'Enter';
          if (!saves && event.key !== 'Escape') return;
          event.preventDefault();
          if (saves) save();
          else actions.stopEditing();
        }}
        placeholder={t(mine ? 'message.editPlaceholder' : 'message.editReplyPlaceholder')}
        autoFocus
      />
      <MessageEditBar onSave={save} onCancel={actions.stopEditing} />
    </>
  );
}
