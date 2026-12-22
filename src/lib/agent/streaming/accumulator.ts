// Module: agent/streaming/accumulator
// Responsibility: Gather a stream's words and hand them on at a pace the screen can
// show, however fast they arrive: one update per interval, on a frame.

/** About twenty updates a second: live to the eye, with most of each frame left free. */
const FLUSH_INTERVAL_MS = 32;

const canPaint = () =>
  typeof requestAnimationFrame === 'function' && globalThis.document?.visibilityState !== 'hidden';

export function createStreamAccumulator(
  onFlush: (text: string) => void,
  flushIntervalMs = FLUSH_INTERVAL_MS,
) {
  let buffer = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame: number | undefined;

  const unschedule = () => {
    clearTimeout(timer);
    if (frame !== undefined) cancelAnimationFrame(frame);
    timer = frame = undefined;
  };

  const flush = () => {
    unschedule();
    if (!buffer) return;
    const text = buffer;
    buffer = '';
    onFlush(text);
  };

  return {
    push(text: string) {
      if (!text) return;
      buffer += text;
      if (timer !== undefined || frame !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        // A hidden tab has no frames, and its reply is still being saved as it comes.
        if (canPaint()) frame = requestAnimationFrame(flush);
        else flush();
      }, flushIntervalMs);
    },
    /** Hands on what has gathered now, for whoever needs it before its time. */
    flush,
    /** Lets go of what has gathered. */
    cancel() {
      unschedule();
      buffer = '';
    },
  };
}
