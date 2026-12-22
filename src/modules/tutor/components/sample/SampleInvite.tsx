import { useState } from 'react';
import { t as coreWord } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { useChatStore } from '@/lib/store';
import { useT } from '@/modules/tutor/i18n';
import { unfinishedSample } from '@/modules/tutor/store/selectors';
import styles from './Sample.module.css';

/**
 * The tutor module's `welcomeTry` slot: a lesson to try before connecting anything. The
 * lesson itself loads when it is asked for.
 */
export function SampleInvite() {
  const t = useT();
  const offered = useChatStore((s) => !!s.ui.flags.experimentalTutor);
  const underWay = useChatStore((s) => !!unfinishedSample(s.chats));
  const [opening, setOpening] = useState(false);
  if (!offered) return null;

  const open = async () => {
    setOpening(true);
    try {
      const { openSample } = await import('@/modules/tutor/sample/player');
      await openSample({ get: useChatStore.getState, set: useChatStore.setState });
    } catch (error) {
      logger.warn('The sample lesson did not open', error);
      useChatStore.getState().setNotice(coreWord('notice.partMissing'));
    } finally {
      setOpening(false);
    }
  };

  return (
    <section className={styles.invite} aria-labelledby="sample-invite">
      <div>
        <h2 id="sample-invite" className={styles.title}>
          {t('sample.invite')}
        </h2>
        <p className={styles.body}>{t('sample.inviteBody')}</p>
      </div>
      <button
        type="button"
        className="btn btn-sm"
        disabled={opening}
        aria-busy={opening}
        onClick={() => void open()}
      >
        {t(underWay ? 'sample.resume' : 'sample.try')}
      </button>
    </section>
  );
}
