import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  namesAnswer,
  pairedDifference,
  scoreChoice,
  type Verdict,
} from '@/modules/tutor/tooling/recallScore';

test('a choice is right, wrong, not known, or not an answer at all', () => {
  assert.equal(scoreChoice('**C.**', 2), 'right');
  assert.equal(scoreChoice('B', 2), 'wrong');
  assert.equal(scoreChoice('Γ', 2), 'right');
  assert.equal(scoreChoice('?', 2), 'unknown');
  assert.equal(scoreChoice('The right one is C', 2), undefined);
  assert.equal(scoreChoice('', 2), undefined);
});

test('an accepted answer is found word for word, whatever its accents, commas or range', () => {
  assert.ok(namesAnswer('It was Ångström, in 1868.', ['Angstrom']));
  assert.ok(
    namesAnswer('About 70,435 people.', [
      '70435 (acceptable range: anything between 66,913 and 74,017)',
    ]),
  );
  // Part of a longer word or number is not the answer.
  assert.ok(!namesAnswer('In 11868.', ['1868']));
  assert.ok(!namesAnswer('Parisian', ['Paris']));
  // The range's own numbers are not the answer.
  assert.ok(!namesAnswer('66,913', ['70435 (acceptable range: between 66,913 and 74,017)']));
});

test('a difference that all questions share is certain, and an even split is none', () => {
  const pair = (a: Verdict, b: Verdict, times: number) =>
    Array.from({ length: times }, (): [Verdict, Verdict] => [a, b]);
  assert.deepEqual(pairedDifference(pair('wrong', 'right', 20), 'wrong'), {
    points: 100,
    low: 100,
    high: 100,
  });
  const even = pairedDifference(
    [...pair('wrong', 'right', 50), ...pair('right', 'wrong', 50)],
    'wrong',
  );
  assert.equal(even.points, 0);
  assert.ok(even.low < -10 && even.high > 10);
});
