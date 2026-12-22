// The sample lesson plays the tutor's real engine from a script, so a line of the script can
// be wrong in ways no type catches: a tool call the engine refuses, a path that never ends.
// These walk it as a visitor would, in a real store on a real database.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repository } from '@/lib/db';
import { LOCALES } from '@/lib/i18n/locales';
import { setLocale } from '@/lib/i18n/state';
import { getMessagesForChat } from '@/lib/messages/transcripts';
import { canRedoReply, loadLearningRecords, playsFromScript } from '@/lib/modules';
import { normalizeChatSettings } from '@/lib/settings/normalize';
import { contestTarget, confidenceOf, openMisconceptions } from '@/modules/tutor/engine';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import { choose, goOn, openSample, takeAction } from '@/modules/tutor/sample/player';
import { BEATS, beatAt, type BeatId } from '@/modules/tutor/sample/script';
import { sampleMessages, type SampleWord } from '@/modules/tutor/sample/words';
import { SAMPLE_OVER } from '@/modules/tutor/store/selectors';
import { createTestStore } from './helpers/createTestStoreState';

/** A visitor: a store whose every tutor command must be one the engine takes. */
async function visit() {
  const store = createTestStore();
  const { dispatchTutor } = store.getState();
  store.setState({
    dispatchTutor: async (...args) => {
      const result = await dispatchTutor(...args);
      assert.ok(result.ok, `refused: ${JSON.stringify(args[1])} ${JSON.stringify(result)}`);
      return result;
    },
  });
  const access = { get: store.getState, set: store.setState };
  await openSample(access);
  const chatId = store.getState().selectedChatId!;

  const chat = () => store.getState().chats.find((entry) => entry.id === chatId)!;
  const at = () => chat().settings.features.tutor!.sample!;
  const state = () => store.getState().tutorSessions[chatId].state;
  const messages = () => getMessagesForChat(store.getState(), chatId);
  const say = async (words: SampleWord) => {
    const reply = beatAt(at()).replies?.find((entry) => entry.words === words);
    assert.ok(reply, `"${words}" is not on offer at ${at()}`);
    await choose(access, chatId, reply);
  };
  const approve = async () => {
    const { proposalId } = state().proposal!;
    await store
      .getState()
      .dispatchTutor(
        chatId,
        { by: 'learner', type: 'approve_plan', proposalId },
        { by: 'learner' },
      );
    await takeAction(access, chatId, 'Approved the plan');
  };
  const answerQuiz = async (right: boolean[]) => {
    const quiz = Object.values(state().quizzes)[0];
    for (const [i, item] of quiz.items.entries()) {
      const choice = right[i] ? item.correct : (item.correct + 1) % item.choices.length;
      await store
        .getState()
        .dispatchTutor(
          chatId,
          { by: 'learner', type: 'answer_quiz_item', quizId: quiz.quizId, itemId: item.id, choice },
          { by: 'learner', messageId: quiz.messageId },
        );
    }
    await takeAction(access, chatId, 'Answered the quiz');
    assert.ok(BEATS[at() as BeatId].waits, 'the explanations are theirs to read first');
    await goOn(access, chatId);
  };
  const correct = async (direction: 'up' | 'down') => {
    const nodeId = state().currentNodeId!;
    await store.getState().dispatchTutor(
      chatId,
      {
        by: 'learner',
        type: 'adjust_mastery',
        nodeId,
        setTo: contestTarget(confidenceOf(state(), nodeId), direction),
      },
      { by: 'learner' },
    );
    await takeAction(access, chatId, 'Said the estimate felt off');
  };
  return { store, access, chatId, chat, at, state, messages, say, approve, answerQuiz, correct };
}

/** Every way through the replies, from the opening to the quiz. */
function waysToTheQuiz(from: BeatId = 'open'): SampleWord[][] {
  const { replies, waits } = BEATS[from];
  if (waits?.for === 'quiz') return [[]];
  if (waits) return waysToTheQuiz(waits.to);
  return replies!.flatMap(({ words, to }) => waysToTheQuiz(to).map((rest) => [words, ...rest]));
}

test('every way through the sample reaches its end, and the engine takes every step', async () => {
  const ways = waysToTheQuiz();
  assert.equal(ways.length, 18);
  for (const [first, ...rest] of ways) {
    for (const right of [
      [true, true],
      [false, false],
    ]) {
      const visitor = await visit();
      await visitor.say(first);
      await visitor.approve();
      for (const words of rest) await visitor.say(words);
      await visitor.answerQuiz(right);
      assert.equal(visitor.at(), 'estimate', [first, ...rest].join(' > '));
      await visitor.say('reply.agree');
      assert.equal(visitor.at(), SAMPLE_OVER);
      for (const { content } of visitor.messages()) {
        assert.ok(content.trim());
        assert.doesNotMatch(content, /\{\w+\}/, 'a placeholder left unfilled');
      }
    }
  }
});

test('the estimate follows what the visitor showed, and so do the tutor’s words', async () => {
  const strong = await visit();
  await strong.say('reply.tilt');
  await strong.approve();
  await strong.say('reply.higher');
  await strong.say('reply.spreads');
  await strong.answerQuiz([true, true]);
  await strong.say('reply.agree');
  const topic = strong.state().currentNodeId!;
  assert.ok(confidenceOf(strong.state(), topic) >= 0.8);
  assert.match(strong.messages().at(-1)!.content, /we would go on/);

  const weak = await visit();
  await weak.say('reply.distance');
  await weak.approve();
  await weak.say('reply.lost');
  await weak.say('reply.same');
  await weak.answerQuiz([false, false]);
  await weak.say('reply.agree');
  assert.ok(confidenceOf(weak.state(), weak.state().currentNodeId!) < 0.2);
  assert.match(weak.messages().at(-1)!.content, /practice this a little more/);
});

test('a mistaken idea is noted, and cleared only when the quiz shows it gone', async () => {
  for (const [right, open] of [
    [[true, true], 0],
    [[true, false], 1],
    [[false, false], 1],
  ] as const) {
    const visitor = await visit();
    await visitor.say('reply.tilt');
    await visitor.approve();
    await visitor.say('reply.closer');
    const topic = visitor.state().currentNodeId!;
    assert.equal(openMisconceptions(visitor.state(), topic).length, 1);
    await visitor.say('reply.spreads');
    await visitor.answerQuiz([...right]);
    assert.equal(openMisconceptions(visitor.state(), topic).length, open);
    const said = visitor.messages().at(-1)!.content;
    assert.equal(said.includes('cleared up'), open === 0);
  }
});

test('correcting the estimate ends the sample where it asks for it, and is only noted before', async () => {
  for (const [direction, inWords, words] of [
    ['down', false, /practice this more/],
    ['up', false, /your word counts/],
    ['down', true, /practice this more/],
    ['up', true, /your word counts/],
  ] as const) {
    const visitor = await visit();
    await visitor.say('reply.tilt');
    await visitor.approve();
    await visitor.say('reply.higher');

    await visitor.correct(direction);
    assert.equal(visitor.at(), 'higher', 'the question still stands');
    assert.match(visitor.messages().at(-1)!.content, /^Noted: it’s \d+% now\. Let’s carry on/);

    await visitor.say('reply.spreads');
    await visitor.answerQuiz([true, false]);
    await visitor.say('reply.how');
    const nodeId = visitor.state().currentNodeId!;
    const before = confidenceOf(visitor.state(), nodeId);
    // From the buttons beside the estimate, or in words: the same correction.
    if (inWords) await visitor.say(direction === 'down' ? 'reply.tooHigh' : 'reply.tooLow');
    else await visitor.correct(direction);
    assert.equal(visitor.at(), SAMPLE_OVER);
    assert.equal(confidenceOf(visitor.state(), nodeId), contestTarget(before, direction));
    assert.match(visitor.messages().at(-1)!.content, words);
  }
});

test('a second click before the first is saved changes nothing', async () => {
  const visitor = await visit();
  const { access, chatId } = visitor;
  await visitor.say('reply.tilt');
  await visitor.approve();
  await visitor.say('reply.higher');
  await visitor.say('reply.spreads');
  await visitor.answerQuiz([true, true]);
  const nodeId = visitor.state().currentNodeId!;
  const before = confidenceOf(visitor.state(), nodeId);
  const said = visitor.messages().length;
  await Promise.all([visitor.say('reply.tooHigh'), visitor.say('reply.tooHigh')]);
  assert.equal(confidenceOf(visitor.state(), nodeId), contestTarget(before, 'down'));
  assert.equal(visitor.messages().length, said + 2);

  await Promise.all([openSample(access), openSample(access)]);
  const again = visitor.store.getState().selectedChatId!;
  assert.notEqual(again, chatId);
  assert.equal(getMessagesForChat(visitor.store.getState(), again).length, 1);
});

test('the sample is an ordinary saved chat that no model, memory or refresher touches', async () => {
  const visitor = await visit();
  await visitor.say('reply.distance');
  await visitor.approve();

  const saved = await repository.loadMessagesForChat(visitor.chatId);
  assert.deepEqual(
    saved.map(({ role, content }) => [role, content]),
    visitor.messages().map(({ role, content }) => [role, content]),
  );
  assert.ok(playsFromScript(visitor.store.getState(), visitor.chatId));
  for (const { id } of visitor.messages()) {
    assert.equal(canRedoReply(visitor.store.getState(), visitor.chatId, id), false);
  }
  assert.deepEqual(await loadLearningRecords({ get: visitor.store.getState }), []);
  // A backup keeps the place, or the chat would come back waiting for a model.
  const again = normalizeChatSettings(JSON.parse(JSON.stringify(visitor.chat().settings)));
  assert.equal(again.features.tutor?.sample, 'testDistance');
});

test('opening the sample again goes back to the one under way, or starts another once it is over', async () => {
  const visitor = await visit();
  const { store, access, chatId } = visitor;
  await visitor.say('reply.unsure');
  await store.getState().newChat();
  await openSample(access);
  assert.equal(store.getState().selectedChatId, chatId);

  await visitor.approve();
  await visitor.say('reply.cannot');
  await visitor.say('reply.spreads');
  await visitor.answerQuiz([true, true]);
  await visitor.say('reply.agree');
  await openSample(access);
  assert.notEqual(store.getState().selectedChatId, chatId);
});

test('in every language the lesson plays, and the mistaken idea reads as theirs once', async () => {
  try {
    for (const { code } of LOCALES) {
      await setLocale(code);
      await sampleMessages.load(code);
      const idea = sampleMessages.t('closer.idea');
      assert.equal(asTheirIdea(idea), idea, `${code}: framed twice`);
      const visitor = await visit();
      await visitor.say('reply.tilt');
      await visitor.approve();
      await visitor.say('reply.closer');
      await visitor.say('reply.spreads');
      await visitor.answerQuiz([true, true]);
      await visitor.say('reply.agree');
      assert.equal(visitor.at(), SAMPLE_OVER, code);
    }
  } finally {
    await setLocale('en');
  }
});
