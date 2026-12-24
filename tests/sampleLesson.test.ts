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
import { openMisconceptions, shownCount, type LineWord } from '@/modules/tutor/engine';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import { choose, goOn, openSample, takeAction } from '@/modules/tutor/sample/player';
import {
  BEATS,
  beatAt,
  lineToCorrect,
  repliesAt,
  type BeatId,
} from '@/modules/tutor/sample/script';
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
    const reply = repliesAt(beatAt(at()), state())?.find((entry) => entry.words === words);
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
  /** From the buttons on a line of the Learning Hub. */
  const correct = async (say: LineWord) => {
    const line = lineToCorrect(state(), say);
    assert.ok(line?.kind === 'skill');
    await store
      .getState()
      .dispatchTutor(
        chatId,
        { by: 'learner', type: 'say_line', say, ...line.ref },
        { by: 'learner' },
      );
    await takeAction(access, chatId, 'Said the list was wrong');
  };
  /** "1 of 2" on the topic in progress. */
  const shown = () => {
    const node = state().plan!.nodes.find(({ id }) => id === state().currentNodeId)!;
    const count = shownCount(state(), node);
    return `${count.shown} of ${count.total}`;
  };
  return {
    store,
    access,
    chatId,
    chat,
    at,
    state,
    messages,
    say,
    approve,
    answerQuiz,
    correct,
    shown,
  };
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

test('the list follows what the visitor showed, and so do the tutor’s words', async () => {
  const strong = await visit();
  await strong.say('reply.unsure');
  await strong.approve();
  await strong.say('reply.cannot');
  await strong.say('reply.spreads');
  assert.equal(strong.shown(), '0 of 2', 'one right answer is not enough');
  await strong.answerQuiz([true, true]);
  assert.equal(strong.shown(), '2 of 2');
  assert.match(strong.messages().at(-1)!.content, /\*\*2 of 2\*\* shown/);
  await strong.say('reply.agree');
  assert.match(strong.messages().at(-1)!.content, /we would go on/);

  const weak = await visit();
  await weak.say('reply.distance');
  await weak.approve();
  await weak.say('reply.lost');
  await weak.say('reply.same');
  await weak.answerQuiz([false, false]);
  assert.equal(weak.shown(), '0 of 2');
  await weak.say('reply.agree');
  assert.match(weak.messages().at(-1)!.content, /practice this a little more/);
});

test('a mistaken idea the visitor shows is noted, whether said before the plan or after', async () => {
  const visitor = await visit();
  await visitor.say('reply.distance');
  await visitor.approve();
  const topic = visitor.state().currentNodeId!;
  const ideas = () =>
    openMisconceptions(visitor.state(), topic).map(({ description }) => description);
  assert.deepEqual(ideas(), ['You thought the Earth is closer to the Sun in summer.']);
  await visitor.say('reply.leans');
  assert.equal(ideas().length, 2);
  assert.match(ideas()[1], /leans closer/);
});

test('only a correction there is a line for is on offer', async () => {
  const offered = async (tilt: SampleWord, right: boolean[]) => {
    const visitor = await visit();
    await visitor.say('reply.unsure');
    await visitor.approve();
    await visitor.say(tilt);
    await visitor.say('reply.spreads');
    await visitor.answerQuiz(right);
    return repliesAt(beatAt(visitor.at()), visitor.state())!.map(({ words }) => words);
  };
  const all = await offered('reply.cannot', [true, true]);
  assert.ok(all.includes('reply.notSure') && !all.includes('reply.knowMore'));
  const none = await offered('reply.lost', [false, false]);
  assert.ok(!none.includes('reply.notSure') && none.includes('reply.knowMore'));
});

test('correcting the list ends the sample where it asks for it, and is only noted before', async () => {
  for (const [say, inWords, count, words] of [
    ['unsure', false, '0 of 2', /practice this more/],
    ['known', false, '1 of 2', /take your word/],
    ['unsure', true, '0 of 2', /practice this more/],
    ['known', true, '1 of 2', /take your word/],
  ] as const) {
    const visitor = await visit();
    await visitor.say('reply.tilt');
    await visitor.approve();
    await visitor.say('reply.higher');

    await visitor.correct('known');
    assert.equal(visitor.at(), 'higher', 'the question still stands');
    assert.match(visitor.messages().at(-1)!.content, /^Noted\. Let’s carry on/);

    await visitor.say('reply.spreads');
    // Wrong on distance: what the visitor claimed to know, the quiz has just disproved.
    await visitor.answerQuiz([true, false]);
    assert.equal(visitor.shown(), '1 of 2');
    await visitor.say('reply.how');
    // From the buttons in the Hub, or in words: the same correction.
    if (inWords) await visitor.say(say === 'unsure' ? 'reply.notSure' : 'reply.knowMore');
    else await visitor.correct(say);
    assert.equal(visitor.at(), SAMPLE_OVER);
    assert.equal(visitor.shown(), count);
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
  assert.equal(visitor.shown(), '1 of 2');
  const said = visitor.messages().length;
  await Promise.all([visitor.say('reply.notSure'), visitor.say('reply.notSure')]);
  assert.equal(visitor.shown(), '0 of 2');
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
