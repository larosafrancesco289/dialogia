import '../styles/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/components/App';
import { CrashBoundary } from '@/components/CrashScreen';
import { initThemeMode } from '@/lib/hooks/useThemeMode';
import { useChatStore } from '@/lib/store';
import { reloadWhenOutdated } from '@/lib/ui/newBuild';
import { applyLanguagePreference } from '@/lib/i18n/preference';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

// The app is one page; an address it does not know (an old link) is that page.
if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');

// The theme class is on <html> already (index.html's inline script); the
// browser's bars follow it from the first frame, and Auto follows the system.
initThemeMode();

reloadWhenOutdated();

// The app opens offline from its second visit. After the page has loaded, so the copies it
// takes never compete with what the page needs; refused (a private window), it is done without.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

// The language is chosen before the first render, so a page in Italian never
// opens in English first: English is bundled, any other is one small chunk.
// A chunk slower than this opens the page in English, and the language
// follows when it lands. The setting follows from then on (and from other
// tabs, through the store).
const LANGUAGE_WAIT_MS = 1500;
const languageReady = Promise.race([
  applyLanguagePreference(useChatStore.getState().ui.language),
  new Promise<void>((resolve) => setTimeout(resolve, LANGUAGE_WAIT_MS)),
]);
useChatStore.subscribe((state, previous) => {
  if (state.ui.language !== previous.ui.language) {
    void applyLanguagePreference(state.ui.language);
  }
});

void languageReady.finally(() =>
  createRoot(container).render(
    <StrictMode>
      <CrashBoundary>
        <App />
      </CrashBoundary>
    </StrictMode>,
  ),
);
