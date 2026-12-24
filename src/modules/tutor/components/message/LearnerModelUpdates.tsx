import { useMemo } from 'react';
import type { Message } from '@/lib/types';
import { ChapterBreak } from './ChapterBreak';
import { MarginNotes } from './MarginNotes';
import { useTutorAffordances } from '@/modules/tutor/ui/useTutorFlags';
import { useTutorSession } from '@/modules/tutor/ui/useTutorSession';
import { effectsByMessage, type MessageEffects } from '@/modules/tutor/ui/messageViews';

function useMessageEffects(messageId: string): MessageEffects | undefined {
  const { session } = useTutorSession();
  return useMemo(
    () => effectsByMessage(session.events).get(messageId),
    [session.events, messageId],
  );
}

/**
 * What the answers marked with a message changed on the checklist, set beneath it. A finished
 * topic is also a chapter break, set after the reply's actions by `TopicCompleted` so it closes
 * the exchange. The whole checklist lives in the Learning Hub, not under each message.
 */
export function LearnerModelUpdates({ message }: { message: Message }) {
  const affordances = useTutorAffordances();
  const lines = useMessageEffects(message.id)?.lines;
  // With the learner model hidden, no mark reaches the chat at all.
  if (!lines?.length || !affordances.showMastery) return null;
  return (
    <div className="px-4 pb-3">
      <MarginNotes lines={lines} />
    </div>
  );
}

/** The chapter break after the message whose events finished a topic. */
export function TopicCompleted({ message }: { message: Message }) {
  const completed = useMessageEffects(message.id)?.completed;
  if (!completed) return null;
  return (
    <div className="px-4 pb-3">
      <ChapterBreak message={message} completion={completed} />
    </div>
  );
}
