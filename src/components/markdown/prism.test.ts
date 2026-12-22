import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlight, isGrammarReady, loadGrammar, normalizeLanguage } from './prism';

const highlighted = async (code: string, language: string) => {
  const grammar = normalizeLanguage(language);
  await loadGrammar(grammar);
  return highlight(code, grammar, false);
};

test('code is escaped plain text until its grammar has loaded', () => {
  assert.equal(isGrammarReady('rust'), false);
  assert.equal(highlight('<b>&"', 'rust', false), '&lt;b&gt;&amp;&quot;');
});

test('a grammar that extends others brings them with it', async () => {
  assert.match(await highlighted('const a: number = 1;', 'tsx'), /token keyword">const/);
  assert.match(await highlighted('class A { public: int b; };', 'c++'), /token keyword">class/);
  assert.match(await highlighted('<?php echo 1;', 'php'), /token/);
});

test('a language Prism has no grammar for stays plain, and is safe', async () => {
  assert.equal(await highlighted('<script>', 'klingon'), '&lt;script&gt;');
  assert.equal(isGrammarReady('klingon'), true);
});

test('highlighted code never carries markup of its own', async () => {
  const html = await highlighted('const a = "<img src=x onerror=alert(1)>";', 'ts');
  assert.doesNotMatch(html, /<img/);
});
