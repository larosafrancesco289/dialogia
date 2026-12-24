import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GOAL_BY,
  goalIn,
  moveAfter,
  nextMove,
  planShownCount,
  shownCount,
  topicChecklist,
  topicTurns,
  topicWorked,
  type NextMove,
} from '@/modules/tutor/engine/checklist';
import { fold } from '@/modules/tutor/engine/fold';
import { harness, type Harness } from '@/modules/tutor/engine/testSupport';

/** Two topics; the learner came for the last skill, which sits in the second. */
function lesson(options: { shown?: boolean; goalSkill?: string } = {}): Harness {
  const h = harness();
  h.tutor({
    type: 'propose_plan',
    goal: 'Add fractions',
    goalSkill: options.goalSkill ?? 'Add unlike fractions',
    nodes: [
      {
        id: 'same',
        name: 'Same size',
        objectives: ['Spot equal fractions', 'Rewrite a fraction', 'Order two fractions'],
        mixups: [
          { belief: 'You thought a bigger bottom means a bigger piece', shown: options.shown },
          { belief: 'You thought 2/4 is more than 1/2' },
        ],
      },
      { id: 'add', name: 'Adding', objectives: ['Add like fractions', 'Add unlike fractions'] },
    ],
  });
  h.learner({ type: 'approve_plan', proposalId: h.state.proposal!.proposalId });
  return h;
}

const node = (h: Harness, id = 'same') => h.state.plan!.nodes.find((n) => n.id === id)!;
const skill = (h: Harness, i = 0) => topicChecklist(h.state, node(h)).skills[i];
const mixup = (h: Harness, i = 0) => topicChecklist(h.state, node(h)).mixups[i];
const asked = (move: NextMove | undefined) => (move?.kind === 'ask' ? move.line.text : move?.kind);
const [bigger, more] = [
  'you-thought-a-bigger-bottom-means-a-bigge',
  'you-thought-2-4-is-more-than-1-2',
].map((mixupId) => ({ nodeId: 'same', mixupId: mixupId.slice(0, 40) }));

describe('what ticks a line', () => {
  test('two right answers of their own, in separate turns', () => {
    const h = lesson();
    assert.equal(skill(h).status, 'unasked');
    h.answer({}, 'r1');
    assert.equal(skill(h).status, 'once');
    h.answer();
    assert.equal(skill(h).status, 'shown');
    assert.deepEqual(shownCount(h.state, node(h)), { shown: 1, total: 3 });
    assert.deepEqual(planShownCount(h.state), { shown: 1, total: 5 });
  });

  test('not an answer they were led to, nor a partly right one', () => {
    const h = lesson();
    h.answer({ helped: true });
    h.answer({ helped: true });
    assert.equal(skill(h).status, 'helped');
    h.answer({ result: 'partly' });
    assert.equal(skill(h).status, 'partly');
  });

  test('a wrong answer takes the tick back, and it is earned again', () => {
    const h = lesson();
    h.answer();
    h.answer();
    h.answer({ result: 'wrong' });
    assert.equal(skill(h).status, 'not_yet');
    h.answer();
    assert.equal(skill(h).status, 'once');
    h.answer();
    assert.equal(skill(h).status, 'shown');
  });

  test('one card is one turn, however many of its questions are on the line', () => {
    const h = lesson();
    h.tutor({
      type: 'give_quiz',
      items: [1, 2].map((n) => ({
        question: `Which equals ${n}/2?`,
        choices: ['this', 'that'],
        correct: 0,
        objective: '1',
      })),
    });
    const quiz = Object.values(h.state.quizzes)[0];
    for (const item of quiz.items) {
      h.learner({ type: 'answer_quiz_item', quizId: quiz.quizId, itemId: item.id, choice: 0 });
    }
    assert.equal(skill(h).tries.length, 2);
    assert.equal(skill(h).status, 'once');
  });

  test('a revision that keeps the words keeps what was shown', () => {
    const h = lesson();
    h.answer();
    h.answer();
    h.tutor({
      type: 'propose_plan',
      goal: 'Add fractions',
      nodes: [{ id: 'same', name: 'Same', objectives: ['Draw one', 'Spot equal fractions'] }],
    });
    h.learner({ type: 'approve_plan', proposalId: h.state.proposal!.proposalId });
    assert.deepEqual(
      topicChecklist(h.state, node(h)).skills.map((line) => line.status),
      ['unasked', 'shown'],
    );
  });
});

describe('mix-ups', () => {
  test('one the first check showed is noted on approval, and asked first', () => {
    const h = lesson({ shown: true });
    assert.deepEqual([mixup(h).noted, mixup(h).status], [true, 'not_yet']);
    assert.equal(asked(nextMove(h.state)), mixup(h).text);
    assert.equal(mixup(h, 1).noted, false);
  });

  test('only questions that would have caught it clear it', () => {
    const h = lesson({ shown: true });
    h.answer();
    h.answer();
    assert.equal(mixup(h).status, 'not_yet', 'right, but the belief gives the same answer');
    h.answer({ tested: [bigger] });
    h.answer({ tested: [bigger] });
    assert.equal(mixup(h).settled, true);
    assert.equal(h.state.mastery.same.misconceptions[0].resolvedBy, 'tutor');
  });

  test('a likely one needs one question, and showing it makes it theirs', () => {
    const h = lesson();
    h.answer({ tested: [bigger] });
    assert.equal(mixup(h).settled, true);
    h.answer({ result: 'wrong', shown: [more] });
    const noted = topicChecklist(h.state, node(h)).mixups.find(
      (m) => m.ref.mixupId === more.mixupId,
    );
    assert.deepEqual([noted?.noted, noted?.status], [true, 'not_yet']);
  });

  test('a belief that was not on the list joins it, and comes back under the same id', () => {
    const h = lesson();
    h.answer({ result: 'wrong', newMixup: 'You thought tops add up' });
    const [first] = h.state.mastery.same.misconceptions;
    assert.equal(first.description, 'You thought tops add up');
    h.learner({ type: 'resolve_misconception', misconceptionId: first.id });
    h.answer({ result: 'wrong', shown: [{ nodeId: 'same', mixupId: first.id }] });
    assert.deepEqual(
      h.state.mastery.same.misconceptions.map((m) => [m.id, m.occurrences, m.resolved]),
      [[first.id, 2, false]],
    );
  });

  test('a belief beside a right answer is not taken for one they hold', () => {
    const h = lesson();
    h.answer({ newMixup: 'You thought tops add up' });
    assert.equal(h.state.mastery.same.misconceptions.length, 0);
  });
});

describe('what is asked next', () => {
  test('one line until it is ticked, then the next', () => {
    const h = lesson();
    assert.equal(asked(nextMove(h.state)), 'Spot equal fractions');
    h.answer();
    assert.equal(asked(nextMove(h.state)), 'Spot equal fractions');
    assert.equal(asked(moveAfter(h.state, 'right')), 'Rewrite a fraction');
    assert.equal(asked(moveAfter(h.state, 'wrong')), 'Spot equal fractions');
    h.answer();
    assert.equal(asked(nextMove(h.state)), 'Rewrite a fraction');
  });

  test('two misses in a row bring an example first', () => {
    const h = lesson();
    h.answer({ result: 'wrong' });
    assert.equal((nextMove(h.state) as { example: boolean }).example, false);
    h.answer({ result: 'wrong' });
    assert.equal((nextMove(h.state) as { example: boolean }).example, true);
  });

  test('after four tries in a row it moves on, and comes back to the line later', () => {
    const h = lesson();
    for (let i = 0; i < 4; i += 1) h.answer({ result: 'wrong' });
    assert.equal(asked(nextMove(h.state)), 'Rewrite a fraction');
    h.answer({ on: 1 });
    h.answer({ on: 1 });
    assert.equal(skill(h).left, false);
  });

  test('the questions of one quiz are one try, so two short quizzes leave no line behind', () => {
    const h = lesson();
    for (const choice of [1, 0]) {
      h.tutor({
        type: 'give_quiz',
        items: ['a', 'b', 'c'].map((question) => ({
          question,
          choices: ['yes', 'no'],
          correct: 0,
          objective: 'Spot equal fractions',
        })),
      });
      const quiz = h.state.quizzes[h.state.awaiting!.id];
      for (const { id } of quiz.items) {
        h.learner({ type: 'answer_quiz_item', quizId: quiz.quizId, itemId: id, choice });
      }
    }
    assert.equal(skill(h).status, 'once');
    assert.equal(skill(h).left, false);
  });

  test('not knowing uses up a try, brings an example, and says nothing against them', () => {
    const h = lesson();
    h.answer({ result: 'unsure' });
    h.answer({ result: 'unsure' });
    const move = nextMove(h.state);
    assert.equal(move?.kind === 'ask' && move.example, true);
    assert.equal(skill(h).status, 'not_yet');
    assert.equal(h.events.filter((e) => e.type === 'evidence_recorded').length, 0);
    h.answer({ result: 'unsure' });
    h.answer({ result: 'unsure' });
    assert.equal(skill(h).left, true);
  });

  test('small steps on nothing listed do not start the count of tries again', () => {
    const h = lesson();
    for (let i = 0; i < 4; i += 1) {
      h.answer({ result: 'wrong' });
      h.answer({ line: undefined, result: 'right' });
    }
    assert.equal(skill(h).left, true);
  });

  test('a topic closes once it has had its turns, whatever is still open', () => {
    const h = lesson({ goalSkill: 'Spot equal fractions' });
    for (let i = 1; i < topicTurns(3); i += 1) {
      h.answer({ line: undefined, result: 'wrong' });
      assert.notEqual(nextMove(h.state)?.kind, 'close', `turn ${i}`);
    }
    h.answer({ line: undefined, result: 'wrong' });
    assert.equal(nextMove(h.state)?.kind, 'close');
    assert.equal(topicWorked(h.state, 'same'), true);
    assert.equal(shownCount(h.state, node(h)).shown, 0);
  });

  test("a goal in words of the tutor's own is the closest skill in the plan", () => {
    const h = lesson({ goalSkill: 'Rewrite one fraction over a new bottom' });
    assert.equal(h.state.plan!.goalSkill?.objective, 'Rewrite a fraction');
  });

  test('the skill they came for is tried by the sixth answer, wherever it sits', () => {
    const h = lesson();
    for (let i = 0; i < GOAL_BY; i += 1) {
      assert.equal(goalIn(h.state), GOAL_BY - i);
      h.answer({ on: i % 3, result: i % 2 ? 'right' : 'wrong' });
    }
    const move = nextMove(h.state);
    assert.equal(asked(move), 'Add unlike fractions');
    assert.equal(move?.kind === 'ask' && move.goal, true);
    h.answer({ line: { nodeId: 'add', objective: 'Add unlike fractions' }, result: 'wrong' });
    assert.equal(goalIn(h.state), undefined);
    assert.equal(h.state.currentNodeId, 'same', 'trying it does not change the topic');
    assert.notEqual(asked(nextMove(h.state)), 'Add unlike fractions');
  });

  test('with every line ticked or left the topic closes, and not before', () => {
    const h = lesson({ goalSkill: 'Spot equal fractions' });
    const close = { by: 'tutor', type: 'complete_topic', how: 'mastered' } as const;
    assert.equal(h.refuse(close).code, 'not_ready');
    h.show();
    assert.equal(asked(nextMove(h.state)), mixup(h).text, 'a likely mix-up is still untested');
    h.answer({ tested: [bigger, more] });
    assert.equal(nextMove(h.state)?.kind, 'close');
    h.tutor(close);
    assert.equal(h.state.phase, 'interlude');
  });

  test('the answer being replied to counts for closing, though its mark comes after', () => {
    const h = harness();
    h.tutor({
      type: 'propose_plan',
      goal: 'One thing',
      nodes: [{ name: 'Only', objectives: ['Do it'] }],
    });
    h.learner({ type: 'approve_plan', proposalId: h.state.proposal!.proposalId });
    const close = { by: 'tutor', type: 'complete_topic', how: 'mastered' } as const;
    assert.equal(h.refuse(close).code, 'not_ready');
    h.answer();
    assert.equal(h.refuse(close).code, 'not_ready');
    h.answering = true;
    h.tutor(close, 'closing');
    h.answer({ nodeId: 'only', line: { nodeId: 'only', objective: 'Do it' } }, 'closing');
    assert.deepEqual(shownCount(h.state, h.state.plan!.nodes[0]), { shown: 1, total: 1 });
  });
});

describe('what the learner says', () => {
  const line = { nodeId: 'same', objective: 'Spot equal fractions' };

  test('"I know this" closes a line until an answer says otherwise, and is not counted as shown', () => {
    const h = lesson();
    h.learner({ type: 'say_line', say: 'known', ...line });
    assert.deepEqual([skill(h).status, skill(h).settled], ['said', true]);
    assert.equal(shownCount(h.state, node(h)).shown, 0);
    assert.equal(asked(nextMove(h.state)), 'Rewrite a fraction');
    h.answer({ result: 'wrong' });
    assert.equal(skill(h).status, 'not_yet');
  });

  test('"not sure" opens a ticked line again', () => {
    const h = lesson();
    h.answer();
    h.answer();
    h.learner({ type: 'say_line', say: 'unsure', ...line });
    assert.equal(skill(h).status, 'unasked');
  });

  test('neither where the checklist is not theirs to correct', () => {
    const h = lesson();
    h.flags = { ...h.flags, learnerModelEditable: false };
    const said = h.decide({ by: 'learner', type: 'say_line', say: 'known', ...line } as never);
    assert.equal(said.ok, false);
  });
});

test('taken up again, a ticked line stays ticked but is asked once more', () => {
  const h = lesson({ goalSkill: 'Spot equal fractions' });
  h.show();
  h.answer({ tested: [bigger, more] });
  h.tutor({ type: 'complete_topic', how: 'mastered' });
  h.learner({ type: 'reopen_topic', nodeId: 'same' });
  assert.equal(skill(h).status, 'shown');
  assert.equal(asked(nextMove(h.state)), 'Spot equal fractions');
  h.answer();
  assert.equal(asked(nextMove(h.state)), 'Rewrite a fraction');
});

test('an answer is marked once, and replay lands on the same state', () => {
  const h = lesson();
  h.answer({}, 'r1');
  const again = {
    by: 'app',
    type: 'mark_answer',
    nodeId: 'same',
    result: 'right',
    helped: false,
    quote: 'again',
    tested: [],
    shown: [],
  } as const;
  const result = h.decide(again as never);
  assert.equal(result.ok, true, 'no reply named, nothing to compare with');
  assert.throws(() => h.answer({}, 'r1'), /already marked/);
  assert.deepEqual(fold(h.events), h.state);
});
