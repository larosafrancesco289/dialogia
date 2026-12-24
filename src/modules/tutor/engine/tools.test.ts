import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOOL_ENDS_TURN,
  TUTOR_TOOLS,
  TUTOR_TOOL_NAMES,
  availableTutorTools,
  decide,
  parseTutorToolCall,
  step,
  tutorToolError,
  tutorStateNote,
  tutorToolResult,
  withAdjustments,
  type TutorToolCommand,
  type TutorToolName,
} from '@/modules/tutor/engine';
import {
  CALCULUS,
  QUIZ_ITEMS,
  harness,
  teaching,
  type Harness,
} from '@/modules/tutor/engine/testSupport';

const available = (h: Harness) => availableTutorTools(h.state, h.flags);

test('availability follows phase, open card, flags and budget', () => {
  const h = harness();
  assert.deepEqual(available(h), ['ask_intake', 'give_diagnostic', 'propose_plan']);

  h.tutor({
    type: 'ask_intake',
    questions: [
      { question: 'a', options: [{ label: 'x' }, { label: 'y' }] },
      { question: 'b', options: [{ label: 'x' }, { label: 'y' }] },
    ],
  });
  assert.deepEqual(
    available(h),
    ['propose_plan'],
    'an open intake blocks every other card; a plan may close it',
  );

  const p = harness();
  p.tutor({ type: 'propose_plan', ...CALCULUS });
  assert.deepEqual(available(p), ['give_diagnostic', 'propose_plan']);

  const t = teaching();
  assert.deepEqual(available(t), ['propose_plan', 'give_quiz', 'complete_topic', 'start_topic']);
  assert.deepEqual(available(teaching({ planEditable: false })), ['give_quiz', 'complete_topic']);

  t.tutor({ type: 'give_quiz', items: QUIZ_ITEMS });
  assert.ok(!available(t).includes('give_quiz'));
  assert.ok(!available(t).includes('propose_plan'));

  const spent = teaching();
  for (let i = 0; i < 3; i += 1) {
    spent.tutor({ type: 'give_quiz', items: QUIZ_ITEMS.slice(0, 1) });
    spent.learner({
      type: 'answer_quiz_item',
      quizId: spent.state.awaiting!.id,
      itemId: 'q1',
      choice: 1,
    });
  }
  assert.ok(!available(spent).includes('give_quiz'));

  const i = teaching();
  i.show();
  i.tutor({ type: 'complete_topic', how: 'mastered' });
  // A finished topic can take a refresher at the chapter break and after the plan.
  assert.deepEqual(available(i), ['give_diagnostic', 'propose_plan', 'give_quiz', 'start_topic']);

  i.learner({ type: 'mark_known', nodeId: 'derivatives' });
  i.learner({ type: 'mark_known', nodeId: 'chain-rule' });
  assert.equal(i.state.phase, 'complete');
  assert.deepEqual(available(i), ['propose_plan', 'give_quiz']);

  // With nothing studied, a finished plan offers only a new one.
  const known = teaching();
  for (const nodeId of ['limits', 'derivatives', 'chain-rule']) {
    known.learner({ type: 'mark_known', nodeId });
    if (known.state.phase === 'interlude') {
      const next = known.state.plan!.nodes.find((n) => n.status === 'not_started');
      if (next) known.learner({ type: 'start_topic', nodeId: next.id });
    }
  }
  assert.equal(known.state.phase, 'complete');
  assert.deepEqual(available(known), ['propose_plan']);
});

const SAMPLES: Record<TutorToolName, TutorToolCommand> = {
  ask_intake: {
    by: 'tutor',
    type: 'ask_intake',
    questions: [
      { question: 'a', options: [{ label: 'x' }, { label: 'y' }] },
      { question: 'b', options: [{ label: 'x' }, { label: 'y' }] },
    ],
  },
  give_diagnostic: { by: 'tutor', type: 'give_diagnostic', topic: 't', items: QUIZ_ITEMS },
  propose_plan: { by: 'tutor', type: 'propose_plan', ...CALCULUS },
  give_quiz: { by: 'tutor', type: 'give_quiz', items: QUIZ_ITEMS },
  complete_topic: { by: 'tutor', type: 'complete_topic', how: 'mastered' },
  start_topic: { by: 'tutor', type: 'start_topic', nodeId: 'derivatives' },
};

const GATE_CODES = new Set(['wrong_phase', 'card_open', 'budget_exhausted', 'not_editable']);

test('an offered tool is never refused by its gate, and a withheld one always is', () => {
  const states: Harness[] = [
    harness(),
    harness(),
    harness(),
    teaching(),
    teaching({ planEditable: false }),
  ];
  states[1].tutor(SAMPLES.ask_intake as never);
  states[2].tutor({ type: 'propose_plan', ...CALCULUS });
  const quizOpen = teaching();
  quizOpen.tutor({ type: 'give_quiz', items: QUIZ_ITEMS });
  const interlude = teaching();
  interlude.tutor({ type: 'complete_topic', how: 'skipped' });
  const complete = teaching();
  for (const nodeId of ['limits', 'derivatives', 'chain-rule']) {
    complete.learner({ type: 'skip_topic', nodeId });
  }
  states.push(quizOpen, interlude, complete);

  for (const h of states) {
    const offered = availableTutorTools(h.state, h.flags);
    for (const name of TUTOR_TOOL_NAMES) {
      const result = decide(h.state, SAMPLES[name], h.ctx());
      const label = `${name} in ${h.state.phase}`;
      if (offered.includes(name)) {
        assert.ok(result.ok || !GATE_CODES.has(result.error.code), label);
      } else {
        assert.ok(!result.ok && GATE_CODES.has(result.error.code), label);
      }
    }
    const note = tutorStateNote(h.state, { flags: h.flags });
    assert.ok(note.includes(`Tools open as this turn starts: ${offered.join(', ')}.`));
  }
});

test('definitions are JSON-schema function tools with usage rules', () => {
  for (const name of TUTOR_TOOL_NAMES) {
    const def = TUTOR_TOOLS[name];
    assert.equal(def.type, 'function');
    assert.equal(def.function.name, name);
    const description = def.function.description ?? '';
    assert.ok(
      description.length > 60 && description.length < 800,
      `${name}: ${description.length}`,
    );
    assert.match(description, TOOL_ENDS_TURN[name] ? /Ends your turn/ : /Does not end your turn/);
    const params = def.function.parameters as Record<string, unknown>;
    assert.equal(params.type, 'object');
    assert.equal(params.additionalProperties, false);
    assert.ok(!('$schema' in params));
  }
  const quiz = TUTOR_TOOLS.give_quiz.function.parameters as {
    properties: { items: { maxItems: number; items: { properties: object; required: string[] } } };
    required: string[];
  };
  assert.equal(quiz.properties.items.maxItems, 5);
  assert.deepEqual(quiz.properties.items.items.required, [
    'question',
    'explanation',
    'choices',
    'correct',
  ]);
  assert.deepEqual(
    Object.keys(quiz.properties.items.items.properties),
    [...quiz.properties.items.items.required, 'objective'],
    'the answer is reached before it is keyed',
  );
  const complete = TUTOR_TOOLS.complete_topic.function.parameters as { required?: string[] };
  assert.equal(complete.required, undefined, 'how defaults to mastered');
});

test('parsing turns arguments into commands, with defaults and topicId mapped to nodeId', () => {
  assert.deepEqual(parseTutorToolCall('complete_topic', undefined), {
    ok: true,
    command: { by: 'tutor', type: 'complete_topic', how: 'mastered', nodeId: undefined },
  });
  const plan = parseTutorToolCall('propose_plan', {
    goal: 'g',
    topics: [{ name: 'A', objectives: ['x'] }],
  });
  assert.ok(plan.ok && plan.command.type === 'propose_plan');
  assert.deepEqual(plan.command.nodes, [{ name: 'A', objectives: ['x'] }]);
  const start = parseTutorToolCall('start_topic', { topicId: 'derivatives' });
  assert.ok(
    start.ok && start.command.type === 'start_topic' && start.command.nodeId === 'derivatives',
  );
});

test('parsing errors are structured', () => {
  const unknown = parseTutorToolCall('record_learning', {});
  assert.ok(!unknown.ok);
  assert.equal(unknown.error.code, 'unknown_tool');
  assert.match(unknown.error.hint, /give_quiz/);

  const json = parseTutorToolCall('give_quiz', '{not json');
  assert.ok(!json.ok && json.error.code === 'invalid_arguments');

  const shape = parseTutorToolCall('give_quiz', {
    items: [{ question: 'q', choices: ['a'], correct: 0 }],
  });
  assert.ok(!shape.ok);
  assert.equal(shape.error.code, 'invalid_arguments');
  assert.match(shape.error.message, /items\.0\.choices/);
  assert.match(shape.error.hint, /give_quiz/);

  assert.ok(!parseTutorToolCall('record_evidence', { kind: 'applied', note: 'n' }).ok);
});

test('parsed tool calls run through step end to end', () => {
  const h = harness();
  let state = h.state;
  const call = (name: TutorToolName, args: unknown) => {
    const parsed = parseTutorToolCall(name, args);
    assert.ok(parsed.ok, JSON.stringify(parsed));
    const result = step(state, parsed.command, h.ctx());
    assert.ok(result.ok, JSON.stringify(result));
    state = result.state;
  };
  call('propose_plan', {
    goal: 'Calculus',
    topics: [
      { id: 'limits', name: 'Limits', objectives: ['x'] },
      { name: 'Derivatives', objectives: ['y'], prerequisites: ['Limits'] },
    ],
  });
  assert.deepEqual(state.proposal?.plan.nodes[1].prerequisites, ['limits']);
  assert.deepEqual(availableTutorTools(state, h.flags), ['give_diagnostic', 'propose_plan']);
});

test('results carry what the model needs and never an answer key', () => {
  const h = teaching();
  const run = (name: TutorToolName, args: unknown) => {
    const parsed = parseTutorToolCall(name, args);
    assert.ok(parsed.ok);
    const before = h.state;
    const events = h.tutor(parsed.command);
    return tutorToolResult(name, before, h.state, events);
  };

  const quiz = run('give_quiz', { items: QUIZ_ITEMS });
  assert.deepEqual(quiz, {
    ok: true,
    shown: 'quiz',
    topic: 'limits',
    quizzesLeft: 2,
    note: 'The learner sees the quiz. The engine grades each answer.',
  });
  assert.doesNotMatch(JSON.stringify(quiz), /correct|lim x/);
  const quizId = h.state.awaiting!.id;
  QUIZ_ITEMS.forEach((item, i) =>
    h.learner({ type: 'answer_quiz_item', quizId, itemId: `q${i + 1}`, choice: item.correct }),
  );

  h.show();
  const done = run('complete_topic', {});
  assert.equal(done.phase, 'interlude');
  assert.equal(done.nextInPlan, 'derivatives');
  assert.match(String(done.note), /chapter break/);
  // A summary written before the call is not written again after it.
  assert.match(String(done.note), /already said what they can now do, write nothing more/);

  const started = run('start_topic', { topicId: 'derivatives' });
  assert.deepEqual(started.topic, {
    id: 'derivatives',
    shown: '0 of 2',
    name: 'Derivatives',
    objectives: ['Define the derivative', 'Apply the power rule'],
  });

  const plan = run('propose_plan', {
    goal: 'More',
    topics: [
      { id: 'limits', name: 'Limits', objectives: ['x'] },
      { name: 'Series', objectives: ['y'] },
    ],
  });
  assert.equal(plan.revision, true);
  assert.deepEqual(plan.topics, ['limits', 'series']);
  assert.deepEqual(plan.keepsProgressFor, ['limits']);

  assert.deepEqual(
    tutorToolError({ code: 'unknown_node', message: 'No topic "x".', hint: 'Valid topic ids: a.' }),
    { ok: false, error: 'unknown_node', message: 'No topic "x".', hint: 'Valid topic ids: a.' },
  );
});

test('parsing is lenient about placeholders and fields that do not apply', () => {
  const filled = parseTutorToolCall('complete_topic', {
    how: 'mastered',
    note: 'N/A',
    topic_id: 'limits',
    confidence: 'high',
  });
  assert.ok(filled.ok && filled.command.type === 'complete_topic', JSON.stringify(filled));
  assert.equal(filled.command.nodeId, 'limits', 'snake_case keys map to the schema');
  assert.equal(filled.command.note, undefined, 'placeholders are dropped');
  assert.ok(filled.adjusted?.some((line) => /confidence/.test(line)));

  const quiz = parseTutorToolCall('give_quiz', {
    title: null,
    items: [
      { question: 'q1', choices: ['a', 'b'], correct: 'B', explanation: '', objective: 1 },
      { question: 'q2', choices: ['x', 'y', 'z'], correct: 'z', objective: '2' },
      { question: 'q3', choices: ['1', '2'], correct: '0' },
    ],
  });
  assert.ok(quiz.ok && quiz.command.type === 'give_quiz', JSON.stringify(quiz));
  assert.deepEqual(
    quiz.command.items.map((item) => item.correct),
    [1, 2, 0],
  );
  assert.deepEqual(
    quiz.command.items.map((item) => item.objective),
    ['1', '2', undefined],
    'a number is as good as its digits',
  );
  assert.equal(quiz.command.title, undefined);
});

test('a plan takes the goal skill and likely mix-ups, and quietly drops a retired field', () => {
  const parsed = parseTutorToolCall('propose_plan', {
    goal: 'g',
    goalSkill: 'y',
    topics: [
      {
        name: 'A',
        objectives: ['x'],
        prerequisites: [''],
        startingEstimate: { value: 40, reason: 'Did it at school' },
        mixups: [{ belief: 'You thought x is z', shown: true }, { belief: 'You thought x is w' }],
      },
      { name: 'B', objectives: ['y'] },
    ],
  });
  assert.ok(parsed.ok && parsed.command.type === 'propose_plan', JSON.stringify(parsed));
  assert.equal(parsed.command.goalSkill, 'y');
  assert.deepEqual(parsed.command.nodes[0].prerequisites, []);
  assert.deepEqual(parsed.command.nodes[0].mixups, [
    { belief: 'You thought x is z', shown: true },
    { belief: 'You thought x is w' },
  ]);
  assert.ok(!('startingEstimate' in parsed.command.nodes[0]));
});

test('a refusal names the fields to change', () => {
  const bad = parseTutorToolCall('complete_topic', { how: 'known' });
  assert.ok(!bad.ok);
  assert.match(bad.error.message, /how: .*'mastered' \| 'skipped'/);
  assert.match(bad.error.hint, /^Change how /);
});

test('an accepted no-op says nothing changed', () => {
  const h = teaching();
  const before = h.state;
  const events = h.tutor({ type: 'start_topic', nodeId: 'limits' });
  assert.deepEqual(events, []);
  const result = tutorToolResult('start_topic', before, h.state, events);
  assert.equal(result.ok, true);
  assert.match(String(result.note), /already in progress/);
  assert.deepEqual(withAdjustments({ ok: true }, []), { ok: true });
  assert.deepEqual(withAdjustments({ ok: true }, ['x']), { ok: true, adjusted: ['x'] });
});

test('closing a topic with a misconception open names it, so it is not called learned', () => {
  const close = (h: Harness) => {
    const before = h.state;
    const events = h.tutor({ type: 'complete_topic', how: 'skipped' });
    return tutorToolResult('complete_topic', before, h.state, events);
  };
  assert.equal(close(teaching()).leftOpen, undefined);

  const h = teaching();
  h.answer({ result: 'wrong', newMixup: 'You plug in too early' });
  const done = close(h);
  assert.deepEqual(done.leftOpen, ['You plug in too early']);
  assert.match(String(done.leftOpenNote), /stay open/);
});
