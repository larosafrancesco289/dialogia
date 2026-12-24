import { CheckIcon, MinusIcon } from '@heroicons/react/24/outline';
import type { LineStatus } from '@/modules/tutor/engine';

/** A checklist line's mark: a tick once shown, half once on the way, a dash when it went wrong. */
export function LineMark({ status, now = false }: { status: LineStatus; now?: boolean }) {
  const ticked = status === 'shown' || status === 'said';
  return (
    <span className={`line-mark is-${status}${now ? ' is-now' : ''}`} aria-hidden="true">
      {ticked ? <CheckIcon /> : status === 'not_yet' ? <MinusIcon /> : null}
    </span>
  );
}
