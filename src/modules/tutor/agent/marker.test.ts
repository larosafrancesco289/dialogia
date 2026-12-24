import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markerMessages, parseMark, type MarkerLine } from '@/modules/tutor/agent/marker';
import { scoreMarks, type MarkerCase } from '@/modules/tutor/tooling/markScore';

const LINES: MarkerLine[] = [
  { id: 's1', kind: 'skill', text: 'Add fractions with the same bottom' },
  { id: 'm1', kind: 'mixup', text: 'You thought you add the bottoms too' },
];

const reply = (over: object = {}) =>
  JSON.stringify({
    working: '7/9; gave 7/9',
    result: 'right',
    helped: false,
    line: 's1',
    tested: [],
    mixups: [],
    new_mixup: null,
    ...over,
  });

test('the marker is given the list, the question, the answer and the reply', () => {
  const text = String(
    markerMessages({ lines: LINES, question: '4/9 + 3/9?', answer: '7/9', reply: 'Yes.' })[1]
      .content,
  );
  assert.match(text, /s1 \(skill\): Add fractions/);
  assert.match(text, /m1 \(mix-up\)/);
  assert.match(text, /4\/9 \+ 3\/9\?[\s\S]*7\/9[\s\S]*Yes\./);
});

test('a mark keeps only ids that are on the list, each as its own kind', () => {
  assert.deepEqual(parseMark(reply(), LINES), {
    result: 'right',
    helped: false,
    line: 's1',
    tested: [],
    mixups: [],
  });
  const odd = parseMark(
    reply({
      result: 'wrong',
      line: 'm1',
      tested: ['s1', 'm1'],
      mixups: ['m1', 'm1', 's1', 'm9'],
      new_mixup: ' You thought x ',
    }),
    LINES,
  );
  assert.deepEqual(odd, {
    result: 'wrong',
    helped: false,
    tested: ['m1'],
    mixups: ['m1'],
    newMixup: 'You thought x',
  });
});

test('nothing is marked on a reply that is not a mark, and unclear help is no credit', () => {
  assert.equal(parseMark('Looks right to me!', LINES), undefined);
  assert.equal(parseMark(reply({ result: 'correct' }), LINES), undefined);
  assert.equal(parseMark(reply({ helped: undefined }), LINES)?.helped, true);
});

test('LaTeX in the working does not cost the mark', () => {
  const text = `\`\`\`json\n{"working": "\\sqrt{4} = 2", "result": "right", "helped": false}\n\`\`\``;
  assert.equal(parseMark(text, LINES)?.result, 'right');
});

test('the score counts ticks that should not happen apart from ordinary disagreement', () => {
  const one = (id: string, results: MarkerCase['truth']['results'], helped: boolean | null) => ({
    id,
    lines: LINES,
    question: '',
    answer: '',
    reply: '',
    truth: { results, helped },
  });
  const cases = [
    one('own', ['right'], false),
    one('led', ['right'], true),
    one('bad', ['wrong', 'partly'], null),
    one('lost', ['right'], false),
  ];
  const mark = { result: 'right' as const, helped: false, tested: [], mixups: [] };
  const marked = [
    { id: 'own', mark },
    { id: 'led', mark },
    { id: 'bad', mark },
    { id: 'lost' },
  ].map((m) => ({ ...m, reply: '', cost: 0.001, ms: 10 }));
  const lines = scoreMarks(cases, marked);
  assert.equal(lines[0], 'Result agrees: 2 of 4: bad');
  assert.equal(lines[1], 'Could not be read: 1: lost');
  assert.equal(lines[3], 'Would tick a line it should not: 2: led bad');
  assert.equal(lines[4], 'Would miss a right answer of their own: 0');
});
