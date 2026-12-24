import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateLessonCost } from '@/modules/tutor/lib/lessonCost';
import type { ModelDescriptor } from '@/lib/types';

const priced = (pricing: ModelDescriptor['pricing']): ModelDescriptor => ({
  id: 'provider/model',
  name: 'Model',
  pricing,
});
const perMillion = (prompt: number, completion: number, read?: number, write?: number) =>
  priced({
    prompt: prompt / 1e6,
    completion: completion / 1e6,
    ...(read == null ? {} : { inputCacheRead: read / 1e6 }),
    ...(write == null ? {} : { inputCacheWrite: write / 1e6 }),
  });

test('the estimate lands on what the test lessons cost', () => {
  const sonnet = estimateLessonCost(perMillion(2, 10, 0.1, 2.5));
  const haiku = estimateLessonCost(perMillion(0.1, 0.5, 0.01, 0.125));
  assert.ok(sonnet && Math.abs(sonnet - 0.467) < 0.01, `${sonnet}`);
  assert.ok(haiku && Math.abs(haiku - 0.023) < 0.005, `${haiku}`);
});

test('no estimate where the price is unknown, free or set per request', () => {
  assert.equal(estimateLessonCost(undefined), undefined);
  assert.equal(estimateLessonCost(priced(undefined)), undefined);
  assert.equal(estimateLessonCost(perMillion(0, 0)), undefined);
  assert.equal(estimateLessonCost(priced({ prompt: -1, completion: -1 })), undefined);
});
