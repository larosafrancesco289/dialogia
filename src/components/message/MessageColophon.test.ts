import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCost } from '@/components/message/MessageColophon';

test('a reply cost reads in dollars, and a tiny one says so', () => {
  assert.equal(formatCost(0.00002, 'usd'), 'under $0.0001');
  assert.equal(formatCost(0.0021, 'USD'), '$0.0021');
  assert.equal(formatCost(0.341, 'usd'), '$0.34');
});
