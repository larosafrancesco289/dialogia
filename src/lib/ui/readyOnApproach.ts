// Module: ui/readyOnApproach
// Responsibility: Fetch what a button opens as the pointer or focus reaches it, so it is there
// by the press.

export function readyOnApproach(load: () => Promise<unknown>) {
  // Only a head start: the press itself asks again, and says so if it fails.
  const getReady = () => void load().catch(() => undefined);
  return { onMouseEnter: getReady, onFocus: getReady };
}
