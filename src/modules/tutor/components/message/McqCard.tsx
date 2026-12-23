import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useChatStore } from '@/lib/store';
import { quizFinished, type QuizItem, type QuizRecord } from '@/modules/tutor/engine';
import { contentVariants } from '@/modules/tutor/components/message/shared';
import { ExerciseFoot } from '@/modules/tutor/components/message/ExerciseFoot';
import { useFollowToQuestion } from '@/modules/tutor/components/message/hooks/useFollowToQuestion';
import { useStepper } from '@/modules/tutor/components/message/hooks/useStepper';
import { Markdown } from '@/components/Markdown';
import { LEDGER } from '@/modules/tutor/lib/ledger';
import { useLedger } from '@/modules/tutor/ui/ledger';
import { useT } from '@/modules/tutor/i18n';

export type McqItem = Omit<QuizItem, 'correct'> & { correct?: number };
export type McqAttempts = Record<string, { choice: number; correct: boolean }>;

/** A quiz card: each answer goes to the engine, which grades it and records the evidence. */
export function QuizCard({
  chatId,
  messageId,
  quiz,
}: {
  chatId: string;
  messageId: string;
  quiz: QuizRecord;
}) {
  const dispatchTutor = useChatStore((s) => s.dispatchTutor);
  const ledger = useLedger();
  const onAnswer = async (itemId: string, choice: number) => {
    const result = await dispatchTutor(
      chatId,
      { by: 'learner', type: 'answer_quiz_item', quizId: quiz.quizId, itemId, choice },
      { by: 'learner', messageId },
    );
    if (!result.ok) return;
    const before = result.before.quizzes[quiz.quizId];
    const after = result.state.quizzes[quiz.quizId];
    if (!after || !quizFinished(after) || (before && quizFinished(before))) return;
    const right = after.items.filter((item) => after.answers[item.id]?.correct).length;
    await ledger(LEDGER.quizFinished(right, after.items.length));
  };
  return <McqCard items={quiz.items} attempts={quiz.answers} onAnswer={onAnswer} />;
}

export function McqCard({
  items,
  attempts,
  onAnswer,
}: {
  items: McqItem[];
  attempts: McqAttempts;
  onAnswer: (itemId: string, choice: number) => void | Promise<void>;
}) {
  const t = useT();
  const isPending = useCallback((item: McqItem) => !attempts[item.id], [attempts]);
  const { total, activeIndex, goToIndex, goNext, activeItem } = useStepper(items, isPending);

  const activeAttempt = activeItem ? attempts[activeItem.id] : undefined;
  const answered = !!activeAttempt;
  // A tap only selects; the answer goes when it is checked, so a thumb that
  // lands on the wrong row while scrolling a phone commits nothing.
  const [selected, setSelected] = useState<number>();
  const [checking, setChecking] = useState(false);
  const { follow, questionRef } = useFollowToQuestion();
  const picked = activeAttempt?.choice ?? selected;
  const correctIdx = typeof activeItem?.correct === 'number' ? activeItem.correct : -1;
  const choiceRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeId = activeItem?.id;
  const isLast = activeIndex >= total - 1;

  useEffect(() => {
    setSelected(undefined);
  }, [activeId]);

  const handleSelect = (choiceIdx: number) => {
    if (!activeItem || answered || checking) return;
    setSelected(choiceIdx);
  };

  // The answer and its explanation stay until the learner presses Next, right or wrong.
  const check = async () => {
    if (!activeItem || answered || checking || selected === undefined) return;
    const choice = selected;
    setChecking(true);
    try {
      await onAnswer(activeItem.id, choice);
    } finally {
      setChecking(false);
    }
    // After the last question there is no Next, and the button goes: focus moves to the answer
    // given, where its mark is.
    if (isLast) choiceRefs.current[choice]?.focus();
  };

  if (!total || !activeItem) return null;

  return (
    <div className="exercise">
      <div className={total === 1 ? 'relative' : 'relative min-h-[200px]'}>
        <AnimatePresence mode="wait">
          <m.div
            key={activeItem.id}
            variants={contentVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex flex-col gap-4"
          >
            <p ref={questionRef} tabIndex={-1} className="exercise__question">
              <Markdown inline content={activeItem.question} />
            </p>
            <div className="exercise__choices">
              {activeItem.choices.map((choice, idx) => {
                const isPicked = picked === idx;
                const isCorrect = correctIdx === idx;
                let state = '';
                if (answered) {
                  if (isCorrect) state = 'is-correct';
                  else if (isPicked) state = 'is-wrong';
                  else state = 'is-muted';
                } else if (isPicked) {
                  state = 'is-picked';
                }
                // Said in words as well as colour and mark: the right answer,
                // and the learner's own when it was not.
                const graded = answered && (isCorrect || isPicked);

                return (
                  <button
                    type="button"
                    key={idx}
                    ref={(el) => {
                      choiceRefs.current[idx] = el;
                    }}
                    className={`choice ${state}`.trim()}
                    onClick={() => handleSelect(idx)}
                    // Not disabled once answered: a disabled button drops focus.
                    aria-disabled={answered || undefined}
                    aria-pressed={answered ? undefined : isPicked}
                  >
                    <span className="choice__mark">{String.fromCharCode(65 + idx)}</span>
                    <span className="choice__body">
                      <Markdown inline content={choice} />
                    </span>
                    {/* The right answer and the learner's own are named when they are two. */}
                    {graded && (
                      <m.span
                        className="choice__grade"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                      >
                        <span className={isCorrect && isPicked ? 'sr-only' : 'choice__label'}>
                          {t(isCorrect ? 'quiz.rightAnswer' : 'quiz.yourAnswer')}
                        </span>
                        {isCorrect ? (
                          <CheckIcon className="choice__end" aria-hidden="true" />
                        ) : (
                          <XMarkIcon className="choice__end" aria-hidden="true" />
                        )}
                      </m.span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Always there, so the verdict is read out as it arrives. */}
            <div role="status">
              <AnimatePresence>
                {answered && (
                  <m.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className={`exercise-feedback${picked === correctIdx ? '' : ' is-wrong'}`}>
                      <p className="exercise-feedback__verdict">
                        {t(picked === correctIdx ? 'quiz.correct' : 'quiz.notQuite')}
                      </p>
                      {activeItem.explanation && (
                        <p className="exercise-feedback__text">
                          <Markdown inline content={activeItem.explanation} />
                        </p>
                      )}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </m.div>
        </AnimatePresence>
      </div>

      <ExerciseFoot
        statuses={items.map((item) => {
          const attempt = attempts[item.id];
          if (!attempt) return 'pending';
          return attempt.correct ? 'correct' : 'incorrect';
        })}
        activeIndex={activeIndex}
        onSelect={goToIndex}
        action={
          answered && isLast ? null : (
            // One button through the whole quiz, so the hand stays where it is.
            <button
              type="button"
              className="btn btn-sm"
              disabled={!answered && selected === undefined}
              onClick={(event) => {
                if (!answered) void check();
                // The second press of a double click on Check: the explanation is still unread.
                else if (event.detail < 2) {
                  follow();
                  goNext();
                }
              }}
            >
              {t(answered ? 'common.next' : 'quiz.check')}
            </button>
          )
        }
      />
    </div>
  );
}
