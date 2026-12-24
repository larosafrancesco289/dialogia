import { useRef } from 'react';
import { shallow } from 'zustand/shallow';
import { ComposerLayout } from '@/components/composer/ComposerLayout';
import { useAnyModelOffered } from '@/lib/hooks/useProviderKeys';
import { useChatStore } from '@/lib/store';
import {
  selectCurrentChat,
  selectIsStreaming,
  selectIsWritingInOtherTab,
} from '@/lib/store/selectors';
import { cn } from '@/lib/ui/cn';
import { useT } from '@/modules/tutor/i18n';
import { choose, goOn, openSample } from '@/modules/tutor/sample/player';
import { beatAt, cardAnswered, isOver, repliesAt } from '@/modules/tutor/sample/script';
import { sampleMessages } from '@/modules/tutor/sample/words';
import { useTutorSession } from '@/modules/tutor/ui/useTutorSession';
import styles from './Sample.module.css';

const store = { get: useChatStore.getState, set: useChatStore.setState };

/**
 * The tutor module's `scriptedReplies` slot: what can be said in the sample lesson, where a
 * lesson's composer would be. It keeps its place while the tutor speaks, so focus has
 * somewhere to stay when the reply that was chosen goes.
 */
export function SampleReplies() {
  const t = useT();
  const word = sampleMessages.useT();
  const { chat, busy } = useChatStore(
    (s) => ({
      chat: selectCurrentChat(s),
      busy: selectIsStreaming(s) || selectIsWritingInOtherTab(s),
    }),
    shallow,
  );
  const { session } = useTutorSession();
  const boxRef = useRef<HTMLDivElement>(null);
  const at = chat?.settings.features.tutor?.sample;
  if (!chat || !at) return null;
  const beat = beatAt(at);
  const replies = repliesAt(beat, session.state);

  const act = (run: () => Promise<void>) => {
    boxRef.current?.focus({ preventScroll: true });
    void run();
  };

  return (
    <ComposerLayout variant="sticky">
      <div
        ref={boxRef}
        className={styles.replies}
        role="group"
        aria-label={t('sample.name')}
        tabIndex={-1}
      >
        {busy ? (
          <p className={styles.hint}>{t('sample.name')}</p>
        ) : isOver(beat) ? (
          <SampleOver />
        ) : replies ? (
          <>
            <p className={styles.hint}>{t('sample.choose')}</p>
            {replies.map((reply) => (
              <button
                key={reply.words}
                type="button"
                className="choice"
                onClick={() => act(() => choose(store, chat.id, reply))}
              >
                <span className="choice__body">{word(reply.words)}</span>
              </button>
            ))}
          </>
        ) : cardAnswered(beat, session.state) ? (
          <button
            type="button"
            // A plan goes on by itself: this is for a page closed before it could.
            className={cn('btn btn-sm', beat.waits?.for === 'plan' && styles.unlessItGoesOn)}
            onClick={() => act(() => goOn(store, chat.id))}
          >
            {t('sample.goOn')}
          </button>
        ) : (
          <p className={styles.hint}>
            {t(beat.waits?.for === 'quiz' ? 'sample.quiz' : 'sample.approve')}
          </p>
        )}
      </div>
    </ComposerLayout>
  );
}

/** The sample is done: the way on is a lesson of one's own. */
function SampleOver() {
  const t = useT();
  const connected = useAnyModelOffered() === true;
  const { setUI, newChat } = useChatStore((s) => ({ setUI: s.setUI, newChat: s.newChat }), shallow);
  return (
    <div className={styles.over}>
      <h2 className={styles.title}>{t('sample.overTitle')}</h2>
      <p className={styles.body}>{t(connected ? 'sample.overReady' : 'sample.overConnect')}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (!connected) {
              setUI({ setupOpen: true });
              return;
            }
            setUI({ overrides: { tutorMode: true } });
            void newChat();
          }}
        >
          {t(connected ? 'sample.start' : 'sample.connect')}
        </button>
        <button type="button" className="btn-ghost btn-sm" onClick={() => void openSample(store)}>
          {t('sample.again')}
        </button>
      </div>
    </div>
  );
}
