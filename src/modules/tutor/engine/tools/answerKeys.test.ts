import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTutorToolCall } from '@/modules/tutor/engine';
import { harness } from '@/modules/tutor/engine/testSupport';

const SULFUR = {
  question: 'How many sulfur atoms are in $Al_2(SO_4)_3$?',
  explanation: 'The 3 outside the bracket applies to the whole sulfate, so there are 3.',
  choices: ['6', '3', '12'],
  correct: [1],
};
const quiz = (...items: unknown[]) => parseTutorToolCall('give_quiz', { items });

test('an item with one right choice becomes a card keyed to it', () => {
  for (const correct of [[1], 1, ['B'], 'B', '1', [1, 1]]) {
    const parsed = quiz({ ...SULFUR, correct });
    assert.ok(parsed.ok && parsed.command.type === 'give_quiz', JSON.stringify(parsed));
    assert.deepEqual(parsed.command.items, [{ ...SULFUR, correct: 1 }]);
  }
});

test('a card with more than one right choice goes back, naming the item', () => {
  for (const name of ['give_quiz', 'give_diagnostic']) {
    const parsed = parseTutorToolCall(name, {
      topic: 'Formulas',
      items: [SULFUR, { ...SULFUR, correct: [0, 2] }, SULFUR],
    });
    assert.ok(!parsed.ok);
    assert.equal(parsed.error.code, 'invalid_arguments');
    assert.equal(parsed.error.message, 'items.1: choices 0 and 2 are all right');
    assert.match(parsed.error.hint, /exactly one is right/);
  }
  assert.ok(!quiz({ ...SULFUR, correct: [] }).ok, 'nor may none be right');
});

test('the same choice twice is refused', () => {
  const parsed = parseTutorToolCall('give_diagnostic', {
    topic: 'Formulas',
    items: [SULFUR, SULFUR, { ...SULFUR, choices: ['3', '3 ', '12'] }],
  });
  assert.ok(parsed.ok);
  assert.match(harness().refuse(parsed.command).message, /Item 3 has the same choice twice/);
});
