import { Component, type ErrorInfo, type PropsWithChildren } from 'react';
import { LogoMark } from '@/components/ui/LogoMark';
import { t } from '@/lib/i18n';
import { logger } from '@/lib/logger';

/**
 * The page when the app itself fails to draw. Nothing is lost (chats are saved as they
 * are written), and it says so, with the one thing that helps and the words to report.
 */
export class CrashBoundary extends Component<PropsWithChildren, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, { componentStack }: ErrorInfo) {
    logger.error('The app failed to render', error, componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="crash" role="alert">
        <LogoMark className="crash__mark" />
        <h1 className="crash__title">{t('crash.title')}</h1>
        <p className="crash__body">{t('crash.body')}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          {t('crash.reload')}
        </button>
        <details className="crash__details">
          <summary>{t('crash.details')}</summary>
          <pre>{error.stack ?? error.message}</pre>
        </details>
      </main>
    );
  }
}
