import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Message } from '@/lib/types';
import { harness } from '@/modules/tutor/engine/testSupport';
import { ignoredProposal } from '@/modules/tutor/agent/compose';

function proposed() {
  const h = harness();
  h.tutor(
    {
      type: 'propose_plan',
      goal: 'Loops',
      nodes: [{ name: 'Range', objectives: ['Predict what range prints'] }],
    },
    'card',
  );
  return h;
}

const typed = (id: string, extra: Partial<Message> = {}) =>
  ({ id, role: 'user', content: '3 4 5', ...extra }) as Message;
const card = { id: 'card', role: 'assistant', content: 'A plan.' } as Message;

test('a first plan the learner types past twice is begun by the app, and the lesson is marked', () => {
  const h = proposed();
  assert.equal(ignoredProposal(h.state, [card, typed('a')]), undefined);
  assert.equal(
    ignoredProposal(h.state, [card, typed('a'), typed('b', { ledger: true })]),
    undefined,
  );
  const { proposalId } = ignoredProposal(h.state, [typed('z'), card, typed('a'), typed('b')])!;

  const result = h.decide({ by: 'app', type: 'start_plan', proposalId });
  assert.deepEqual(result.ok && result.events.map((e) => [e.type, e.by]), [
    ['plan_approved', 'system'],
    ['topic_started', 'system'],
  ]);
});

test('a change to a plan already in force waits for the learner', () => {
  const h = proposed();
  h.learner({ type: 'approve_plan', proposalId: h.state.proposal!.proposalId });
  h.tutor(
    {
      type: 'propose_plan',
      goal: 'Loops',
      nodes: [{ name: 'While', objectives: ['Write a while loop'] }],
    },
    'card',
  );
  assert.ok(h.state.proposal);
  assert.equal(ignoredProposal(h.state, [card, typed('a'), typed('b'), typed('c')]), undefined);
});
