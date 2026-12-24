import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TUTOR_TOOLS, parseTutorToolCall } from '@/modules/tutor/engine';
import { harness } from '@/modules/tutor/engine/testSupport';

const SULFUR = {
  question: 'How many sulfur atoms are in $Al_2(SO_4)_3$?',
  working: 'The 3 outside the bracket multiplies one S: 3.',
  choices: ['6', '3', '12'],
  check: [
    { why: 'multiplies by the 2 of Al', right: false },
    { why: 'one S, three times', right: true },
    { why: 'counts the oxygens', right: false },
  ],
  correct: 1,
  explanation: 'The 3 applies to the whole sulfate.',
};
const marked = (...right: boolean[]) =>
  SULFUR.check.map((entry, i) => ({ ...entry, right: right[i] }));
const quiz = (...items: unknown[]) => parseTutorToolCall('give_quiz', { items });

test('the model is asked for the working, then the choices, then the key', () => {
  for (const name of ['give_quiz', 'give_diagnostic'] as const) {
    const { items } = (
      TUTOR_TOOLS[name].function.parameters as {
        properties: { items: { items: { properties: object; required: string[] } } };
      }
    ).properties.items;
    const order = ['question', 'working', 'choices', 'check', 'correct'];
    assert.deepEqual(Object.keys(items.properties).slice(0, 6), [...order, 'explanation'], name);
    assert.deepEqual(items.required, order, name);
  }
});

test('the working stops at parsing: neither the command nor the saved card has it', () => {
  const { working: _working, check: _check, ...shown } = SULFUR;
  const parsed = quiz(SULFUR);
  assert.ok(parsed.ok && parsed.command.type === 'give_quiz');
  assert.deepEqual(parsed.command.items, [shown]);
  assert.equal(parsed.adjusted, undefined);

  const diagnostic = parseTutorToolCall('give_diagnostic', {
    topic: 'Formulas',
    items: [SULFUR, SULFUR, SULFUR],
  });
  assert.ok(diagnostic.ok && diagnostic.command.type === 'give_diagnostic');
  const [event] = harness().tutor(diagnostic.command);
  assert.ok(event.type === 'diagnostic_given');
  assert.deepEqual(event.items[0], { id: 'q1', ...shown });
});

test('a card whose own check does not leave exactly the keyed choice right is refused', () => {
  const refused = (item: unknown, message: RegExp) => {
    const parsed = quiz(SULFUR, item);
    assert.ok(!parsed.ok);
    assert.equal(parsed.error.code, 'invalid_arguments');
    assert.match(parsed.error.message, message);
    assert.doesNotMatch(parsed.error.message, /items\.0/);
    assert.match(parsed.error.hint, /exactly one is right.*give_quiz/);
  };
  refused({ ...SULFUR, correct: 0 }, /items\.1: correct is 0, but the check marks choice 1/);
  refused({ ...SULFUR, check: marked(true, true, false) }, /items\.1: .* choices 0 and 1 right/);
  refused({ ...SULFUR, check: marked(false, false, false) }, /items\.1: .* no choice right/);
});

test('a card without the working is still taken, and the model is told', () => {
  const { working: _working, check: _check, ...bare } = SULFUR;
  for (const item of [
    bare,
    { ...bare, working: null, check: null },
    { ...bare, working: ' ', check: ['wrong', 'right', 'wrong'] },
  ]) {
    const parsed = quiz(item);
    assert.ok(parsed.ok && parsed.command.type === 'give_quiz', JSON.stringify(parsed));
    assert.deepEqual(parsed.command.items, [bare]);
    assert.equal(parsed.adjusted?.length, 1);
    assert.match(parsed.adjusted![0], /items\.0 came without a full working or check/);
  }
  const short = quiz({ ...SULFUR, check: SULFUR.check.slice(0, 2) });
  assert.ok(short.ok);
  assert.match(short.adjusted![0], /without a full check/);
});

test('the same choice twice is refused', () => {
  const h = harness();
  const parsed = parseTutorToolCall('give_diagnostic', {
    topic: 'Formulas',
    items: [SULFUR, SULFUR, { ...SULFUR, choices: ['3', '3 ', '12'] }],
  });
  assert.ok(parsed.ok);
  const error = h.refuse(parsed.command as never);
  assert.match(error.message, /Item 3 has the same choice twice/);
});
