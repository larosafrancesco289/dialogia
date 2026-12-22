import { useEffect, type RefObject } from 'react';
import { logger } from '@/lib/logger';
import { whenIdle } from '@/lib/ui/lazy';

type MediumZoomFactory = typeof import('medium-zoom').default;
type MediumZoomInstance = ReturnType<MediumZoomFactory>;

/**
 * Attaches medium-zoom to the images under `rootRef` once `content` has
 * rendered, off the critical path. Skipped while streaming.
 */
export function useImageZoom(
  rootRef: RefObject<HTMLElement | null>,
  content: string,
  streaming?: boolean,
) {
  useEffect(() => {
    if (streaming) return;
    let zoom: MediumZoomInstance | undefined;
    let cancelled = false;
    const run = async () => {
      try {
        const root = rootRef.current;
        if (!root) return;
        const images = root.querySelectorAll('img');
        if (images.length === 0) return;
        const mediumZoom = (await import('medium-zoom')).default as MediumZoomFactory;
        if (!cancelled) {
          // The same darkroom as the attachment lightbox.
          zoom = mediumZoom(images, { background: 'var(--lightbox-scrim)', margin: 24 });
        }
      } catch (error) {
        logger.error('Failed to initialize image zoom', error);
      }
    };
    const callOff = whenIdle(() => void run(), 2000);
    return () => {
      cancelled = true;
      callOff();
      try {
        zoom?.detach?.();
      } catch (error) {
        logger.error('Failed to detach zoom', error);
      }
    };
  }, [rootRef, content, streaming]);
}
