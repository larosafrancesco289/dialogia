import { useEffect, useState } from 'react';
import { Markdown, type MarkdownCitationSource } from '@/components/Markdown';
import { StreamingMarkdown } from '@/components/message/StreamingMarkdown';
import { LogoMark } from '@/components/ui/LogoMark';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useT } from '@/lib/i18n';
import { rendersAsBlocks } from '@/lib/markdown/blocks';
import type { Message } from '@/lib/types';
import { cn } from '@/lib/ui/cn';
import { retryWaitLine, silentWaitLine } from '@/lib/ui/responseActivity';
import { penIsLive, toolCallInFlight } from '@/lib/ui/streaming';
import styles from './MessageCard.module.css';

/** The time, told again every second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [active]);
  return now;
}

/**
 * A wait, said quietly beside the mark. It stands out of the flow, so neither its
 * arrival nor its leaving (the moment anything arrives) moves the reply. Hidden from
 * screen readers, which would otherwise hear it every second; the status already says
 * a reply is coming.
 */
function WaitLine({ line, afterPen }: { line: string; afterPen?: boolean }) {
  if (!line) return null;
  return (
    <span
      className={cn(styles.silentWait, afterPen && styles.silentWaitAfterPen, 'motion-fade')}
      aria-hidden="true"
    >
      {line}
    </span>
  );
}

/** A long wait for the next word, counted up from `since`, or from when the mark appeared. */
function SilentWait({
  since,
  still,
  counts = true,
  afterPen,
}: {
  since?: number;
  /** Said from the start when motion is reduced, since the mark then stands still. */
  still: string;
  /** Whether the wait is long enough, at some point, to be said with its seconds. */
  counts?: boolean;
  afterPen?: boolean;
}) {
  const [startedAt] = useState(() => since ?? Date.now());
  const now = useNow(counts);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  useT();
  const line = (counts && silentWaitLine(now - startedAt)) || (reducedMotion ? still : '');
  return <WaitLine line={line} afterPen={afterPen} />;
}

/** The provider was busy, and the request goes out again at `until`: counted down. */
function RetryWait({ until, afterPen }: { until: number; afterPen?: boolean }) {
  const now = useNow(true);
  useT();
  return <WaitLine line={retryWaitLine(until - now)} afterPen={afterPen} />;
}

/** How long the words may pause before the pen says the model is still at work. */
const QUIET_MS = 1000;

/** When the reply's words last changed, once they have rested QUIET_MS while `active`. */
function useQuietSince(content: string, active: boolean): number | undefined {
  // The rest belongs to the words it was measured on, so new words end it in
  // the same render rather than an effect later (which painted the pen under
  // the first word for a frame after a long wait).
  const [quiet, setQuiet] = useState<{ content: string; since: number }>();
  useEffect(() => {
    if (!active) return;
    const changedAt = Date.now();
    const timer = window.setTimeout(() => setQuiet({ content, since: changedAt }), QUIET_MS);
    return () => window.clearTimeout(timer);
  }, [content, active]);
  return active && quiet?.content === content ? quiet.since : undefined;
}

/**
 * The words are out but the turn goes on: a tool call is being written or run (a card,
 * a search), or the model works on its next round. The mark answers where what comes
 * next lands.
 */
function WorkingPen({
  message,
  quietSince,
  retryAt,
}: {
  message: Message;
  quietSince?: number;
  retryAt?: number;
}) {
  const t = useT();
  return (
    <div className="markdown" role="status" aria-label={t('message.stillWorking')}>
      <p>
        <LogoMark className={styles.pen} live />
        {retryAt !== undefined ? (
          <RetryWait until={retryAt} afterPen />
        ) : (
          <SilentWait
            // Remounted when the words rest, so the count starts there.
            key={quietSince ?? 'busy'}
            since={quietSince}
            counts={quietSince !== undefined && !toolCallInFlight(message)}
            still={t('message.stillWorking')}
            afterPen
          />
        )}
      </p>
    </div>
  );
}

/** The mark, answering, before the first word. */
function FirstWordWait({ retryAt }: { retryAt?: number }) {
  const t = useT();
  return (
    <div className="markdown" role="status" aria-label={t('message.writing')}>
      <p className={styles.waiting}>
        <LogoMark className={cn(styles.pen, styles.penWaiting)} live />
        {retryAt !== undefined ? (
          <RetryWait key={retryAt} until={retryAt} />
        ) : (
          <SilentWait still={t('message.writing')} />
        )}
      </p>
    </div>
  );
}

/** A reply's words, from the wait for the first to the finished page. */
export function ReplyBody({
  message,
  sources,
  isWriting,
  hasModuleContent,
  retryAt,
}: {
  message: Message;
  sources?: MarkdownCitationSource[];
  isWriting: boolean;
  /** A module shows something of its own with this reply (a card), words or not. */
  hasModuleContent: boolean;
  /** The provider was busy: when this reply's request goes out again. */
  retryAt?: number;
}) {
  const { content } = message;
  const quietSince = useQuietSince(content, isWriting);
  // The reasoning line is up (thinking, or a tool call): its mark does the waiting.
  const ledgerUp = !!message.reasoning?.trim() || !!message.toolCalls?.length;

  // Set where the first word will land, in the reply's own paragraph, so the
  // text arrives exactly where it waited.
  if (isWriting && !content && !ledgerUp) return <FirstWordWait retryAt={retryAt} />;

  if (isWriting && !content && !hasModuleContent) {
    // Thinking or at a tool, no words yet: the reply keeps the line its first
    // word will land on, so neither the reasoning's arrival nor the answer's
    // shifts anything. The line stays empty: one live mark at a time.
    return (
      <div className="markdown" aria-hidden="true">
        <p>
          {retryAt !== undefined ? <RetryWait key={retryAt} until={retryAt} afterPen /> : '\u00a0'}
        </p>
      </div>
    );
  }

  // One tree from the first word to the finished reply (and for a reply opened from
  // history): were the two states different components, React would rebuild the whole
  // reply on screen the moment it ended.
  if (isWriting || rendersAsBlocks(content)) {
    const penLive =
      isWriting &&
      (penIsLive(message, quietSince !== undefined) || (retryAt !== undefined && !!content.trim()));
    return (
      <>
        <StreamingMarkdown content={content} sources={sources} streaming={isWriting} />
        {penLive && <WorkingPen message={message} quietSince={quietSince} retryAt={retryAt} />}
      </>
    );
  }
  return <Markdown content={content} sources={sources} />;
}
