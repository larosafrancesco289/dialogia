import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStreamAccumulator } from '@/lib/agent/streaming/accumulator';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function gather(intervalMs: number) {
  const emitted: string[] = [];
  return {
    emitted,
    accumulator: createStreamAccumulator((text) => emitted.push(text), intervalMs),
  };
}

test('words that arrive together are handed on together', async () => {
  const { emitted, accumulator } = gather(10);
  accumulator.push('Hello');
  accumulator.push(' world');
  assert.deepEqual(emitted, []);
  await wait(25);
  assert.deepEqual(emitted, ['Hello world']);
});

test('lines and long pieces keep the same pace: no more updates than the screen can show', async () => {
  const { emitted, accumulator } = gather(10);
  for (let line = 0; line < 50; line += 1) accumulator.push(`- item ${line}\n`);
  accumulator.push('x'.repeat(5000));
  assert.deepEqual(emitted, []);
  await wait(25);
  assert.equal(emitted.length, 1);
});

test('flush hands on what is waiting, once', async () => {
  const { emitted, accumulator } = gather(10);
  accumulator.push('pending');
  accumulator.flush();
  assert.deepEqual(emitted, ['pending']);
  await wait(25);
  assert.deepEqual(emitted, ['pending']);
});

test('cancel lets go of what is waiting', async () => {
  const { emitted, accumulator } = gather(10);
  accumulator.push('pending');
  accumulator.cancel();
  await wait(25);
  assert.deepEqual(emitted, []);
});

test('a hidden tab, which draws no frames, still gets its words', async () => {
  const scope = globalThis as Record<string, unknown>;
  const before = { document: scope.document, requestAnimationFrame: scope.requestAnimationFrame };
  let framesAsked = 0;
  scope.document = { visibilityState: 'hidden' };
  scope.requestAnimationFrame = () => (framesAsked += 1);
  try {
    const { emitted, accumulator } = gather(5);
    accumulator.push('kept');
    await wait(20);
    assert.deepEqual(emitted, ['kept']);
    assert.equal(framesAsked, 0);
  } finally {
    Object.assign(scope, before);
  }
});
