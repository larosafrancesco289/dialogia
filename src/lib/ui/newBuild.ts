// Module: ui/newBuild
// Responsibility: A tab left open across a release asks for chunks the new build no longer
// has, and only a reload can give it them. A chunk can also be missing because the network
// is, and then a reload helps nothing and costs whatever was on screen: so it asks first.

import { useChatStore } from '@/lib/store';
import { anyTurnActive } from '@/lib/ui/streaming';

const STAMP = 'dialogia-reloaded-for-chunk';
/** One reload is enough: the chunk may be missing for a reason the new build shares. */
const RELOAD_AGAIN_AFTER_MS = 60_000;

/** Whether the site now serves another build than the one this page is running. */
async function isOutdated(): Promise<boolean> {
  const running = document.querySelector('script[type="module"][src]')?.getAttribute('src');
  // The query is one the service worker holds nothing under, so the server answers.
  const page = await fetch(`/index.html?build=${Date.now()}`, { cache: 'no-store' });
  return page.ok && !!running && !(await page.text()).includes(running);
}

function reloadedLately(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(STAMP) ?? 0) < RELOAD_AGAIN_AFTER_MS)
      return true;
    sessionStorage.setItem(STAMP, String(Date.now()));
    return false;
  } catch {
    return true; // Nowhere to note a reload, so nothing to stop them repeating.
  }
}

/** Reloads into a new build when a chunk of this one is gone, never over a reply being written. */
export function reloadWhenOutdated() {
  window.addEventListener('vite:preloadError', () => {
    void isOutdated()
      .then((outdated) => {
        if (!outdated || anyTurnActive(useChatStore.getState().ui) || reloadedLately()) return;
        window.location.reload();
      })
      // No answer: the network is what is missing, and what asked for the chunk copes.
      .catch(() => undefined);
  });
}
