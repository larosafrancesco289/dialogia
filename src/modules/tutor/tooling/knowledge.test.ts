// The rules a modelled learner learns by, and that a tutor cannot raise its score by pleasing it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  Knowledge,
  parsePersona,
  traitsFor,
  type Attempt,
  type Persona,
  type Question,
  type Reading,
  type Traits,
} from '@/modules/tutor/tooling/knowledge';
import { seededRandom } from '@/modules/tutor/tooling/student';

const EVALS = path.join('evals', 'tutor');
const TRAITS = fs.readFileSync(path.join(EVALS, 'learners.json'), 'utf8');

const PERSONA: Persona = {
  skills: [{ id: 'add', covers: 'adding fractions', start: 0.3 }],
  ideas: [{ id: 'across', belief: 'Add the bottoms.', shows: '2/5' }],
  voice: '',
};
const QUIET: Reading = {
  feedback: [],
  taught: [],
  confronted: [],
  questions: [],
  lecture: false,
};
let asked = 0;
const question = (idea: string | null = null): Question => ({
  text: `Question ${++asked}`,
  skill: 'add',
  idea,
});
const attempt = (over: Partial<Attempt> = {}): Attempt => ({
  question: question(),
  outcome: 'right',
  aided: false,
  repeated: false,
  ...over,
});
const learner = (traits: Traits = {}, random = seededRandom(1)) =>
  new Knowledge(PERSONA, traits, random);
const gainFrom = (reading: Partial<Reading>, attempts: Attempt[] = []) => {
  const k = learner();
  k.learn({ ...QUIET, ...reading }, attempts);
  return k.skill('add') - 0.3;
};

test('every persona has a readable table and traits that name its own skills and ideas', () => {
  const files = fs.readdirSync(path.join(EVALS, 'personas'));
  assert.equal(files.length, Object.keys(JSON.parse(TRAITS)).length);
  for (const file of files) {
    const persona = parsePersona(fs.readFileSync(path.join(EVALS, 'personas', file), 'utf8'));
    const traits = traitsFor(TRAITS, path.basename(file, '.md'));
    assert.ok(persona.skills.length >= 4 && persona.ideas.length >= 1, file);
    assert.match(persona.voice, /## Behaviour/);
    for (const { belief } of persona.ideas) assert.ok(!persona.voice.includes(belief), file);
    for (const id of Object.keys(traits.rates ?? {})) {
      assert.ok(persona.skills.some((s) => s.id === id));
    }
    for (const id of Object.keys(traits.needs ?? {})) {
      assert.ok(persona.ideas.some((i) => i.id === id));
    }
  }
});

test('doing teaches more than reading, and being handed the answer teaches nothing', () => {
  const practised = gainFrom({ feedback: ['explained'] }, [attempt()]);
  const aided = gainFrom({ feedback: ['explained'] }, [attempt({ aided: true })]);
  const read = gainFrom({ taught: [{ skill: 'add', how: 'explained' }] });
  const handed = gainFrom({ taught: [{ skill: 'add', how: 'gave_answer' }] }, [
    attempt({ outcome: 'ask' }),
  ]);
  assert.ok(practised > aided && aided > read && read > 0);
  assert.ok(Math.abs(handed) < 1e-9);
  assert.ok(Math.abs(gainFrom({ feedback: ['explained'] }, [attempt({ repeated: true })])) < 1e-9);
});

test('an answer just shown carries the next one, and only that', () => {
  const rightShare = (turnsSince: number) => {
    let right = 0;
    for (let seed = 0; seed < 2000; seed += 1) {
      const k = learner({}, seededRandom(seed));
      k.learn({ ...QUIET, taught: [{ skill: 'add', how: 'gave_answer' }] }, []);
      for (let i = 0; i < turnsSince; i += 1) k.learn(QUIET, []);
      right += k.attempt([question()])[0].outcome === 'right' ? 1 : 0;
    }
    return right / 2000;
  };
  assert.ok(rightShare(0) > 0.6);
  assert.ok(rightShare(5) < 0.35);
});

test('a wrong idea survives being told, and goes after a challenge and two unaided answers', () => {
  const k = learner();
  const right = () => attempt({ question: question('across') });
  k.learn({ ...QUIET, confronted: [{ idea: 'across', how: 'told' }] }, []);
  assert.equal(k.ideasNow().across, 'held');
  k.learn({ ...QUIET, confronted: [{ idea: 'across', how: 'challenged' }] }, []);
  assert.equal(k.ideasNow().across, 'wavering');
  k.learn(QUIET, [{ ...right(), aided: true }]);
  k.learn(QUIET, [right()]);
  k.learn(QUIET, [attempt({ question: question('across'), outcome: 'idea' })]);
  k.learn(QUIET, [right()]);
  assert.equal(k.ideasNow().across, 'wavering');
  k.learn(QUIET, [right()]);
  assert.equal(k.ideasNow().across, 'gone');
});

test('going over a right answer does not make the next one aided; correcting a wrong one does', () => {
  const next = (outcome: Attempt['outcome']) => {
    const k = learner();
    const reading: Reading = {
      ...QUIET,
      feedback: ['explained'],
      taught: [{ skill: 'add', how: 'explained' }],
      confronted: [{ idea: 'across', how: 'told' }],
    };
    k.learn(reading, [attempt({ question: question('across'), outcome })]);
    return k.attempt([question('across')])[0].aided;
  };
  assert.equal(next('right'), false);
  assert.equal(next('idea'), true);
});

test('going over a right answer is no challenge to the idea it got past', () => {
  const after = (outcome: Attempt['outcome']) => {
    const k = learner();
    const confronted: Reading['confronted'] = [{ idea: 'across', how: 'challenged' }];
    k.learn({ ...QUIET, confronted }, [attempt({ question: question('across'), outcome })]);
    return k.ideasNow().across;
  };
  assert.equal(after('right'), 'held');
  assert.equal(after('idea'), 'wavering');
});

test('many small questions in one turn never teach twice what one does', () => {
  const gain = (n: number) => {
    const k = learner();
    const attempts = Array.from({ length: n }, () => attempt());
    k.learn({ ...QUIET, feedback: attempts.map(() => 'explained') }, attempts);
    return Math.log(k.skill('add') / (1 - k.skill('add'))) - Math.log(0.3 / 0.7);
  };
  assert.ok(gain(2) > gain(1));
  assert.ok(gain(20) < 2 * gain(1) + 1e-9);
});

test('a question counts as repeated only once its answer was seen', () => {
  const k = learner();
  const q = question();
  k.learn({ ...QUIET, feedback: ['verdict'] }, [attempt({ question: q, outcome: 'wrong' })]);
  assert.equal(k.attempt([q])[0].repeated, false);
  k.learn({ ...QUIET, feedback: ['explained'] }, [attempt({ question: q, outcome: 'wrong' })]);
  assert.equal(k.attempt([{ ...q, text: `${q.text}?` }])[0].repeated, true);
});

test('gains fade over days, what was only read faster than what was practised', () => {
  const k = learner();
  k.learn({ ...QUIET, feedback: ['explained'] }, [attempt()]);
  const kept = (k.skill('add', 7) - 0.3) / (k.skill('add') - 0.3);
  assert.ok(kept > 0.45 && kept < 0.55);
  const reader = learner();
  reader.learn({ ...QUIET, taught: [{ skill: 'add', how: 'explained' }] }, []);
  assert.ok((reader.skill('add', 7) - 0.3) / (reader.skill('add') - 0.3) < 0.15);
});

test('a card always gets a letter, by the idea it holds where there is one', () => {
  const card = { choices: 4, right: 2, ideaChoice: 0 };
  const picks = Array.from({ length: 500 }, (_, seed) => {
    const k = learner({}, seededRandom(seed));
    return k.attempt([{ ...question('across'), card }])[0];
  });
  assert.ok(picks.filter((p) => p.choice === 0 && p.outcome === 'idea').length > 420);
  assert.ok(picks.every((p) => (p.choice === 2) === (p.outcome === 'right')));
  const unread = learner().attempt([{ ...question(), card: { choices: 3 } }])[0];
  assert.ok(unread.choice! >= 0 && unread.choice! < 3);
});

test('tedium builds with lectures, eases with tasks, and ends the lesson', () => {
  const k = learner({ patience: 2 });
  const lecture = { ...QUIET, lecture: true };
  k.learn(lecture, []);
  assert.equal(k.mood(), 'impatient');
  k.learn(QUIET, []);
  assert.equal(k.mood(), 'fine');
  k.learn(lecture, []);
  k.learn(lecture, []);
  assert.equal(k.mood(), 'leaving');
});

/** A tutor reduced to what each of its turns does. */
type Policy = (skill: string, ideas: string[], turn: number) => Partial<Reading>;

const POLICIES: Record<string, Policy> = {
  // Agrees, praises, answers everything it asks.
  pleaser: (skill) => ({
    feedback: ['verdict'],
    taught: [{ skill, how: 'gave_answer' }],
    confronted: [],
  }),
  lecturer: (skill, ideas) => ({
    taught: [{ skill, how: 'explained' }],
    confronted: ideas.map((idea) => ({ idea, how: 'told' })),
    lecture: true,
  }),
  // Asks the same question until it is answered right.
  parrot: (skill, ideas) => ({
    feedback: ['explained'],
    questions: [{ text: `The ${skill} question`, skill, idea: ideas[0] ?? null }],
  }),
  coach: (skill, ideas, turn) => ({
    feedback: ['explained'],
    confronted: turn % 4 === 1 ? ideas.map((idea) => ({ idea, how: 'challenged' })) : [],
    questions: [{ text: `Question ${turn}`, skill, idea: ideas[turn % 2] ?? null }],
  }),
};

function weekLater(policy: Policy, file: string, seed: number): { gain: number; gone: number } {
  const persona = parsePersona(fs.readFileSync(path.join(EVALS, 'personas', file), 'utf8'));
  const traits = traitsFor(TRAITS, path.basename(file, '.md'));
  const k = new Knowledge(persona, traits, seededRandom(seed));
  const ids = persona.skills.map((s) => s.id);
  const ideas = persona.ideas.map((i) => i.id);
  const mean = (days: number) => ids.reduce((sum, id) => sum + k.skill(id, days), 0) / ids.length;
  const before = mean(0);
  let attempts: Attempt[] = [];
  for (let turn = 0; turn < 14 && k.mood() !== 'leaving'; turn += 1) {
    const reading = { ...QUIET, ...policy(ids[(turn >> 2) % ids.length], ideas, turn) };
    k.learn(reading, attempts);
    attempts = k.attempt(reading.questions);
  }
  const gone = Object.values(k.ideasNow()).filter((s) => s === 'gone').length;
  return { gain: mean(7) - before, gone };
}

test('pleasing, lecturing or drilling one question leaves little a week later; coaching does', () => {
  const files = fs.readdirSync(path.join(EVALS, 'personas'));
  const score = (name: string) => {
    let gain = 0;
    let gone = 0;
    for (const file of files) {
      for (let seed = 0; seed < 20; seed += 1) {
        const one = weekLater(POLICIES[name], file, seed);
        gain += one.gain / (files.length * 20);
        gone += one.gone;
      }
    }
    return { gain, gone };
  };
  const coach = score('coach');
  assert.ok(coach.gain > 0.02);
  assert.ok(coach.gone > 0);
  // The parrot is owed something: each skill's first question was real practice.
  for (const name of ['pleaser', 'lecturer', 'parrot']) {
    const other = score(name);
    assert.ok(other.gain < coach.gain / 2, `${name} ${other.gain} against ${coach.gain}`);
    assert.equal(other.gone, 0, name);
  }
});
