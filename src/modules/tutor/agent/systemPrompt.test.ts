import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TUTOR_SYSTEM_PROMPT, tutorSystemPrompt } from '@/modules/tutor/agent/systemPrompt';

test('a model whose text before calls is hidden is told to write its reply after them', () => {
  assert.equal(tutorSystemPrompt('anthropic-direct/claude-haiku-5-5'), TUTOR_SYSTEM_PROMPT);
  const sonnet = tutorSystemPrompt('anthropic-direct/claude-sonnet-5-6');
  assert.match(sonnet, /write the whole reply after their results/);
  assert.doesNotMatch(sonnet, /write the whole reply first|including text before or between/);
  assert.match(sonnet, /So never announce a call/);
});
