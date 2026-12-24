import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortDate } from '@/lib/ui/shortDate';
import { CALCULUS, QUIZ_ITEMS, harness, teaching } from '@/modules/tutor/engine/testSupport';
import {
  cardsForMessage,
  carriedOverWords,
  effectsByMessage,
  readableNote,
  seamOpen,
} from '@/modules/tutor/ui/messageViews';

const session = (h: ReturnType<typeof harness>) => ({
  events: h.events,
  state: h.state,
  loaded: true,
});

test('a graded answer from an older lesson reads as a sentence', () => {
  assert.equal(
    readableNote('Diagnostic, wrong: "Which is larger?"'),
    'You missed a quick check question: “Which is larger?”',
  );
  assert.equal(readableNote('Saw why'), 'Saw why');
});

/** The lines under a message, as "status text". */
const under = (h: ReturnType<typeof harness>, messageId: string) =>
  effectsByMessage([...h.events])
    .get(messageId)
    ?.lines.map((line) => `${line.status} ${line.text}`);

test('each answer leaves its line under the reply that marked it, as it stood then', () => {
  const h = teaching();
  h.answer({ result: 'wrong' }, 'reply-1');
  h.answer({}, 'reply-2');
  h.answer({}, 'reply-3');
  assert.deepEqual(under(h, 'reply-1'), ['not_yet Evaluate simple limits']);
  assert.deepEqual(under(h, 'reply-2'), ['once Evaluate simple limits']);
  assert.deepEqual(under(h, 'reply-3'), ['shown Evaluate simple limits']);

  // What the learner says in the Hub is not something the reply did.
  h.learner({
    type: 'say_line',
    nodeId: 'limits',
    objective: 'Evaluate simple limits',
    say: 'unsure',
  });
  assert.deepEqual(under(h, 'reply-3'), ['shown Evaluate simple limits']);
});

test('an answer about no line of the list leaves nothing under its reply', () => {
  const h = teaching();
  h.answer({ line: undefined }, 'reply-1');
  assert.equal(under(h, 'reply-1'), undefined);
});

test('a carried-over topic says where it was studied, and that it is shown again here', () => {
  const at = {
    chatId: 'chat-src',
    topic: 'Limits',
    estimate: 0.84,
    studiedAt: new Date(new Date().getFullYear(), 8, 27).getTime(),
  };
  // The date as the reader's own English writes it ("27 Sep", "Sep 27").
  const date = shortDate(at.studiedAt);
  assert.equal(
    carriedOverWords(at, 'Limits', 'Learning limits'),
    `You studied this before: Learning limits (${date}). You’ll show it again here.`,
  );
  assert.equal(
    carriedOverWords(at, 'Limits of functions', undefined),
    `You studied this before: Limits in another learning session (${date}). You’ll show it again here.`,
  );
  assert.equal(
    carriedOverWords(at, 'Limits of functions', 'Calculus I'),
    `You studied this before: Limits in Calculus I (${date}). You’ll show it again here.`,
  );
});

test('a proposal card settles for good: approved, changes requested, revised below', () => {
  const h = harness();
  h.tutor({ type: 'propose_plan', ...CALCULUS }, 'plan-1');
  const first = h.state.proposal!.proposalId;
  assert.equal(cardsForMessage(session(h), 'plan-1').proposal?.status, 'pending');

  h.learner({ type: 'decline_plan', proposalId: first, feedback: 'Shorter' }, 'plan-1');
  assert.equal(cardsForMessage(session(h), 'plan-1').proposal?.status, 'declined');

  h.tutor({ type: 'propose_plan', ...CALCULUS, nodes: CALCULUS.nodes.slice(0, 2) }, 'plan-2');
  assert.equal(cardsForMessage(session(h), 'plan-1').proposal?.status, 'replaced');

  h.learner({ type: 'approve_plan', proposalId: h.state.proposal!.proposalId }, 'plan-2');
  assert.equal(cardsForMessage(session(h), 'plan-1').proposal?.status, 'replaced');
  assert.equal(cardsForMessage(session(h), 'plan-2').proposal?.status, 'approved');
});

test('a chapter break keeps what happened at its seam, even once the topic is done again', () => {
  const h = teaching();
  h.show();
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-1');
  h.learner({ type: 'more_practice', nodeId: 'limits' });
  h.show();
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-3');
  h.learner({ type: 'start_topic', nodeId: 'derivatives' });

  const effects = effectsByMessage(h.events);
  const old = effects.get('reply-1')!.completed!;
  assert.equal(old.reopened, true, 'still back for more practice');
  assert.equal(old.nextNodeId, undefined, 'the later Go on belongs to the later break');
  assert.deepEqual(old.standing, { shown: 1, total: 1, left: [] });
  const again = effects.get('reply-3')!.completed!;
  assert.equal(again.reopened, undefined);
  assert.equal(again.nextNodeId, 'derivatives');
});

test('a topic taken up again from Revise settles its break before any later choice', () => {
  const h = teaching();
  h.show();
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-1');
  h.learner({ type: 'reopen_topic', nodeId: 'limits' });
  h.learner({ type: 'mark_known', nodeId: 'derivatives' });
  h.learner({ type: 'start_topic', nodeId: 'chain-rule' });
  const completed = effectsByMessage(h.events).get('reply-1')!.completed!;
  assert.equal(completed.reopened, true);
  assert.equal(completed.nextNodeId, undefined);
});

test('the reply that finishes a topic keeps its line beside the chapter break', () => {
  const h = teaching();
  h.answer({}, 'reply-0');
  h.answering = true;
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-1');
  // The answer it replied to is marked once the reply is done, and still lands on the break.
  h.answer({ nodeId: 'limits' }, 'reply-1');
  const effects = effectsByMessage(h.events).get('reply-1')!;
  assert.equal(effects.completed?.nodeId, 'limits');
  assert.deepEqual(effects.completed?.standing, { shown: 1, total: 1, left: [] });
  assert.deepEqual(
    effects.lines.map((line) => line.status),
    ['shown'],
  );
});

const UNSURE = {
  type: 'say_line',
  nodeId: 'limits',
  objective: 'Evaluate simple limits',
  say: 'unsure',
} as const;

test('a correction at an open chapter break moves its count, and the settled break keeps it', () => {
  const h = teaching();
  h.show();
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-1');
  // A copy each time: the app's log is a new array per change, and the replay is cached per array.
  const breakOf = () => effectsByMessage([...h.events]).get('reply-1')!.completed!;
  assert.equal(breakOf().standing?.shown, 1);

  // "Not sure about this one" in the Hub while the break still asks whether to move on.
  h.learner(UNSURE);
  const unsure = { shown: 0, total: 1, left: ['Evaluate simple limits'] };
  assert.deepEqual(breakOf().standing, unsure, 'the live break states the list as it is');

  h.learner({ type: 'start_topic', nodeId: 'derivatives' });
  assert.equal(breakOf().nextNodeId, 'derivatives');
  assert.deepEqual(breakOf().standing, unsure, 'settled on what the learner went on with');

  // Later changes to the topic belong to later exchanges, not to this seam.
  h.learner({ ...UNSURE, say: 'known' });
  assert.deepEqual(breakOf().standing, unsure);
});

test('a chapter break stays open through a correction at the seam, until something starts', () => {
  const h = teaching();
  h.show();
  h.tutor({ type: 'complete_topic', how: 'mastered' }, 'reply-1');
  const open = (messageId = 'reply-1') =>
    seamOpen(effectsByMessage([...h.events]).get(messageId)?.completed, h.state.phase);
  assert.equal(open(), true);
  assert.equal(open('reply-0'), false, 'a message without a break');

  // A correction in the Hub is no choice at the seam.
  h.learner(UNSURE);
  assert.equal(open(), true, 'the learner still chooses what comes next');

  h.learner({ type: 'start_topic', nodeId: 'derivatives' });
  assert.equal(open(), false);
});

test('an evidence note speaks to the learner, without the engine prefix', () => {
  assert.equal(
    readableNote('Starting estimate from the diagnostic: knows the terms'),
    'knows the terms',
  );
  assert.equal(
    readableNote('From what the learner said before the plan'),
    'From what you said before the plan',
  );
  assert.equal(readableNote('Learner explained it well'), 'You explained it well');
  assert.equal(
    readableNote('Quiz, right: "What is the derivative of f at t..."'),
    'You answered a quiz question correctly: “What is the derivative of f at t…”',
  );
});
