import { createElement, lazy, Suspense, type ComponentProps, type ComponentType } from 'react';

/**
 * A component whose code loads when it first renders; nothing shows until then. The
 * boundary comes with it, so it is used like any other component.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the props are recovered by ComponentProps<T>
export function lazyComponent<T extends ComponentType<any>>(
  load: () => Promise<T>,
): ComponentType<ComponentProps<T>> {
  const Lazy = lazy(() => load().then((component) => ({ default: component })));
  return function LazyBoundary(props: ComponentProps<T>) {
    return createElement(Suspense, { fallback: null }, createElement(Lazy, props));
  };
}

/**
 * Runs `work` when the browser has nothing better to do, or after `timeoutMs`
 * whatever it is doing. Returns the way to call it off.
 */
export function whenIdle(work: () => void, timeoutMs: number): () => void {
  // Safari has no requestIdleCallback; a moment after the page settles is close.
  if (typeof window.requestIdleCallback !== 'function') {
    const timer = setTimeout(work, Math.min(300, timeoutMs));
    return () => clearTimeout(timer);
  }
  const handle = window.requestIdleCallback(work, { timeout: timeoutMs });
  return () => window.cancelIdleCallback(handle);
}

/** Asks for a chunk until it comes, for one the app cannot do without. */
export async function untilLoaded<T>(load: () => Promise<T>, waitMs = 500): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return untilLoaded(load, Math.min(waitMs * 2, 15_000));
  }
}
