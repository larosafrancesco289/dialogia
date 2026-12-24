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

test('the estimate is near what the test lessons cost, and no more exact than they were', () => {
  // Sonnet's two cost $0.380 and $0.248, Haiku's one $0.026.
  assert.equal(estimateLessonCost(perMillion(2, 10, 0.1, 2.5)), 0.3);
  assert.equal(estimateLessonCost(perMillion(0.1, 0.5, 0.01, 0.125)), 0.02);
});

test('without a cache price, all that is read costs the full price', () => {
  assert.equal(estimateLessonCost(perMillion(2, 10)), 1.5);
});

test('no estimate where the price is unknown, free or set per request', () => {
  assert.equal(estimateLessonCost(undefined), undefined);
  assert.equal(estimateLessonCost(priced(undefined)), undefined);
  assert.equal(estimateLessonCost(perMillion(0, 0)), undefined);
  assert.equal(estimateLessonCost(priced({ prompt: -1, completion: -1 })), undefined);
});
