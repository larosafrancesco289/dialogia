import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { readFencedCode } from '@/components/markdown/CodeFrame';

const fenced = (className: string | undefined, text: string) =>
  createElement('code', { className }, text);

test('a fence’s language is read whole, punctuation and all', () => {
  assert.equal(readFencedCode(fenced('language-c++', 'int a;')).language, 'c++');
  assert.equal(readFencedCode(fenced('language-c#', 'int a;')).language, 'c#');
  assert.equal(readFencedCode(fenced('hljs language-tsx', '<A/>')).language, 'tsx');
});

test('a fence with no language is still read', () => {
  assert.deepEqual(readFencedCode(fenced(undefined, 'plain')), {
    language: undefined,
    code: 'plain',
  });
  assert.deepEqual(readFencedCode(null), { code: '' });
});
