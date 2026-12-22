// Module: tutor engine log
// Responsibility: which events of a log still count. Apart from `fold`, so the app can ask
// what a reply put up without loading the reducer.

import type { TutorEvent } from '@/modules/tutor/engine/events';

/**
 * The log in seq order without what a later `reply_retracted` took back:
 * every event before it that carries the retracted reply's message id. A
 * regenerated reply keeps its id, so events after the retraction count again.
 */
export function effectiveEvents(events: readonly TutorEvent[]): TutorEvent[] {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  const retractedAt = new Map<string, number>();
  for (const event of sorted) {
    if (event.type === 'reply_retracted') retractedAt.set(event.replyId, event.seq);
  }
  if (!retractedAt.size) return sorted;
  return sorted.filter((event) => {
    if (!event.messageId) return true;
    const at = retractedAt.get(event.messageId);
    return at == null || event.seq > at;
  });
}
