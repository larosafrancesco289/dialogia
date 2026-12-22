import {
  createElement,
  lazy,
  Suspense,
  useState,
  type ComponentProps,
  type ComponentType,
} from 'react';

type LazyOptions<Props> = {
  /** Shown while the code is on its way, and in its place if it does not come. */
  fallback?: ComponentType<Props>;
  /** Told when the code does not come, to say so where a person asked for it. */
  onMissing?: () => void;
};

/**
 * A component whose code loads when it first renders. The boundary comes with it, so it is
 * used like any other component. Code that will not download costs only this component, never
 * the app around it, and is asked for again the next time one mounts; an error in the
 * component itself still reaches the app's crash screen.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the props are recovered by ComponentProps<T>
export function lazyComponent<T extends ComponentType<any>>(
  load: () => Promise<T>,
  { fallback: Fallback = () => null, onMissing }: LazyOptions<ComponentProps<T>> = {},
): ComponentType<ComponentProps<T>> {
  const attempt = () =>
    lazy<ComponentType<ComponentProps<T>>>(() =>
      load().then(
        (component) => ({ default: component }),
        () => {
          latest = attempt();
          onMissing?.();
          return { default: Fallback };
        },
      ),
    );
  let latest = attempt();
  return function LazyBoundary(props: ComponentProps<T>) {
    // The one it mounted with: another put in its place would start its state over.
    const [Lazy] = useState(() => latest);
    return createElement(
      Suspense,
      { fallback: createElement(Fallback, props) },
      createElement(Lazy, props),
    );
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

/**
 * Asks for a module until it comes, for one the app cannot do without. A browser remembers a
 * module it could not fetch and fails it again without asking, but under another query it is
 * one it has not met. Its address is on the preload link the build adds for it, found by the
 * module's `name`; only Chromium's error says it. `load` is a bare `import()`, since that is
 * what the address gives back.
 */
export async function untilLoaded<T>(
  load: () => Promise<T>,
  name: string,
  waitMs = 500,
): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    const address = document.querySelector<HTMLLinkElement>(`link[href*="/${name}-"]`)?.href;
    const again = address
      ? () => import(/* @vite-ignore */ `${address}?again=${Date.now()}`)
      : load;
    return untilLoaded(again, name, Math.min(waitMs * 2, 15_000));
  }
}
