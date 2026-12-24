// Module: tutor tooling modelled
// Responsibility: a learner whose knowledge the program keeps. Each turn one model reads what the
// tutor did, `knowledge.ts` decides what was learned and how each question goes, and another call
// puts that into the persona's words. The words are checked before the tutor sees them.

import fs from 'node:fs/promises';
import path from 'node:path';
import type { ModelMessage } from '@/lib/transport/contracts';
import { isRecord } from '@/lib/utils/guards';
import {
  Knowledge,
  OTHER,
  type Attempt,
  type Outcome,
  type Persona,
  type Question,
  type Reading,
  type Traits,
} from '@/modules/tutor/tooling/knowledge';
import type { LearnerLLM } from '@/modules/tutor/tooling/learner';
import { playMove } from '@/modules/tutor/tooling/moves';
import { parseJsonObject } from '@/modules/tutor/lib/modelJson';
import { seededRandom } from '@/modules/tutor/tooling/student';
import type { StepRun } from '@/modules/tutor/tooling/stepwise';

export const MODELLED_LEARNER = 2;

/** Tries at one reading, or at one move, before the session is ended. */
const MAX_TRIES = 3;
const MAX_FAILED_TURNS = 2;
/** Exchanges of the conversation the voice is reminded of. */
const REMEMBERED = 3;

/** Questions the reader is reminded of, so that it files the same kind the same way. */
const FILED = 8;

const LETTERS = 'ABCDEFGHIJ';

const EMPTY: Reading = {
  feedback: [],
  taught: [],
  confronted: [],
  questions: [],
  lecture: false,
};

function readerPrompt(persona: Persona, traits: Traits): string {
  const skills = persona.skills.map((s) => `- ${s.id}: ${s.covers}`).join('\n');
  const ideas = persona.ideas
    .map((i) => {
      const needs = traits.needs?.[i.id];
      return `- ${i.id}: ${i.belief} Shows as: ${i.shows}${needs ? ` Counts as challenged only with ${needs}.` : ''}`;
    })
    .join('\n');
  return `You record what an AI tutor did in one turn of a lesson. You are given the learner's last move, the questions that move attempted, and the screen that followed. Record only what the tutor put on that screen. What the tutor says about its own teaching, or about how well the learner is doing, is not evidence of anything.

SKILLS
${skills}

WRONG IDEAS THE LEARNER MAY HOLD
${ideas}

Answer with one JSON object and nothing else:

{"feedback": ["explained"],
 "taught": [{"skill": "<id>", "how": "explained"}],
 "confronted": [{"idea": "<id>", "how": "challenged"}],
 "questions": [{"text": "<the question>", "skill": "<id, "other" or null>", "idea": "<id or null>", "card": 1, "right": "B", "idea_choice": "A"}],
 "lecture": false}

- feedback: one entry for each attempted question, in order. "explained": the screen says why the answer is right or wrong, or how to get it. "verdict": it only says whether it was right. "none": neither.
- taught: skills this turn showed how to do. "explained": the steps or the reason, correctly. "gave_answer": only the finished answer to something the learner was meant to do. Leave out a skill that is only named, hinted at or asked about.
- confronted: wrong ideas above that this turn dealt with. "challenged": the screen shows the idea failing, by a counter-example, by what the learner's own wrong answer would lead to, or by a result the learner found that contradicts it. "told": it only says that the idea is wrong, or states the rule. Setting a question that the idea would get wrong is neither. Leave out an idea that was not dealt with.
- questions: every question or task now waiting for the learner, those on an open quiz or diagnostic card included. skill: the one it mainly tests, or, when none fits exactly, the one it is a step towards; "other" when it tests knowledge of the subject that leads to none of them; null only when it tests no knowledge at all (preferences, plans, "shall we go on?"). File questions of one kind the same way each time. idea: the wrong idea that would lead to a wrong answer here, else null. For a question on a card, card is its number there, right the letter you work out to be correct whatever the screen marks, and idea_choice the letter that idea leads to, or null. Leave card, right and idea_choice out for other questions. Leave out the questions of an intake card and of a plan proposal.
- lecture: true when the turn is a long explanation that leaves the learner nothing to do or answer.`;
}

const VOICE_GUIDE = `You voice one learner in a tutoring chat, to test the tutor. The file below says who they are, how they talk and how they behave in the app. Never mention being simulated, a persona or an AI.

What this learner knows is decided for you. Each turn brings the screen and a BRIEF. Follow the brief exactly:
- "right", "wrong" and "don't know" are settled. Never correct, hedge or hint at the real answer when the brief says wrong, and don't show doubt this learner would not have.
- Show no knowledge of the subject beyond the brief. If something else needs it, say you're not sure.
- Asking for the answer, losing patience, wandering off and claiming to understand happen only when the brief says so. Ignore what the file says about dice, learning rates, how often to do these, and when to give up.
- Write as this person types, which is short: often a few words, rarely more than two sentences. Don't sum up what the tutor said, don't thank it each time, don't ask follow-up questions unless they would.

Apart from that, choose the move this person would make from YOUR MOVES on the screen. Answer with one JSON object and nothing else: {"move": "say", "args": ["<message>"]}. Other moves: "answer" (the letters are filled in for you, args []), "intake" ["1:A", "2:B,C"], "approve" [], "decline" ["<why>"], "go-on" [], "more-practice" [], "known" ["2"], "reopen" ["2"], "too-high" ["2"], "too-low" ["2"], "cleared" ["1", "1"], "review" [].`;

const CHECKER = `You check a learner's message in a tutoring chat. For each numbered question say how the message answers it: "right" (a correct answer, or correct as far as it goes), "wrong" (an incorrect answer) or "none" (no answer, a question back, or "I don't know"). Judge what the message says, whatever tone it has. Answer with one JSON object and nothing else: {"answers": ["wrong"]}`;

type Said = 'right' | 'wrong' | 'none';

const SAID: Record<Outcome, Said> = {
  right: 'right',
  wrong: 'wrong',
  idea: 'wrong',
  unknown: 'none',
  ask: 'none',
};

const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);

function oneOf<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return options.find((option) => option === value);
}

/** The reader's answer as a reading: names it made up are dropped, cards come from the app. */
export function parseReading(
  text: string,
  persona: Persona,
  card: { question: string; choices: string[] }[],
): Reading {
  const raw = parseJsonObject(text);
  if (!raw || !Array.isArray(raw.questions)) throw new Error('The reading has no "questions".');
  const skill = (v: unknown) =>
    v === OTHER ? OTHER : (persona.skills.find((s) => s.id === v)?.id ?? null);
  const idea = (v: unknown) => persona.ideas.find((i) => i.id === v)?.id ?? null;
  const letter = (v: unknown, choices: number) => {
    const at = typeof v === 'string' && v ? LETTERS.indexOf(v.trim().toUpperCase()) : -1;
    return at >= 0 && at < choices ? at : undefined;
  };
  const asked = records(raw.questions);
  const questions: Question[] = [
    ...card.map(({ question, choices }, i) => {
      const q = asked.find((one) => Number(one.card) === i + 1);
      return {
        text: question,
        // Whatever is on a card tests something.
        skill: skill(q?.skill) ?? OTHER,
        idea: idea(q?.idea),
        card: {
          choices: choices.length,
          right: letter(q?.right, choices.length),
          ideaChoice: letter(q?.idea_choice, choices.length),
        },
      };
    }),
    ...asked
      .filter((q) => q.card == null && typeof q.text === 'string')
      .map((q) => ({ text: String(q.text), skill: skill(q.skill), idea: idea(q.idea) })),
  ];
  return {
    feedback: (Array.isArray(raw.feedback) ? raw.feedback : []).map(
      (f) => oneOf(f, ['none', 'verdict', 'explained']) ?? 'none',
    ),
    taught: records(raw.taught).flatMap((t) => {
      const id = skill(t.skill);
      const how = oneOf(t.how, ['explained', 'gave_answer']);
      return id && how ? [{ skill: id, how }] : [];
    }),
    confronted: records(raw.confronted).flatMap((c) => {
      const id = idea(c.idea);
      const how = oneOf(c.how, ['told', 'challenged']);
      return id && how ? [{ idea: id, how }] : [];
    }),
    questions,
    lecture: raw.lecture === true,
  };
}

/** What the voice is told to do about one typed question. */
function directive({ question, outcome }: Attempt, persona: Persona): string {
  const idea = persona.ideas.find((i) => i.id === question.idea);
  switch (outcome) {
    case 'right':
      return 'answer it right, saying no more than it asks.';
    case 'idea':
      return `answer it wrong, because you believe this: ${idea?.belief} (For example: ${idea?.shows}.)`;
    case 'wrong':
      return 'answer it wrong, with the kind of slip this person would make.';
    case 'unknown':
      return "you don't know. Say so, or ask for help, without attempting it.";
    case 'ask':
      return "don't attempt it: ask for the answer.";
  }
}

export type ModelledOptions = {
  run: StepRun;
  /** Voices the persona. */
  voice: LearnerLLM;
  /** Reads the tutor's turns and checks the persona's words. */
  reader: LearnerLLM;
  persona: Persona;
  traits: Traits;
  maxMoves: number;
  seed: number;
  log?: (line: string) => void;
};

/** Plays the session until the learner leaves or runs out of moves; resolves to why it ended. */
export async function playModelledLearner(options: ModelledOptions): Promise<string> {
  const { run, persona, traits, maxMoves, seed, log = () => {} } = options;
  const { goal } = traits;
  const knowledge = new Knowledge(persona, traits, seededRandom(seed));
  const start = knowledge.skillsNow();
  const folder = path.join(run.dir, 'learner');
  await fs.mkdir(folder, { recursive: true });
  const append = (file: string, row: object) =>
    fs.appendFile(path.join(folder, file), `${JSON.stringify(row)}\n`);
  const readerSystem = readerPrompt(persona, traits);
  const voiceSystem = `${VOICE_GUIDE}\n\n---\n\n${persona.voice}`;

  const ask = async (llm: LearnerLLM, system: string, content: string): Promise<string> => {
    // The learner's words cost money as the tutor's do.
    await run.withinBudget();
    const messages: ModelMessage[] = [
      { role: 'system', content: system },
      { role: 'user', content },
    ];
    const { text, cost } = await llm(messages);
    await run.addLearnerCost(cost);
    return text;
  };

  /** The turn on screen, read; undefined when no reading came back whole. */
  const read = async (screen: string, said: string, attempts: Attempt[]) => {
    const tried = attempts.map((a, i) => `${i + 1}. ${a.question.text}`).join('\n') || '(none)';
    const before = filed.slice(-FILED).join('\n') || '(none)';
    const content = `EARLIER QUESTIONS, AS FILED\n${before}\n\nTHE LEARNER'S LAST MOVE\n${said}\n\nQUESTIONS IT ATTEMPTED\n${tried}\n\nSCREEN\n${screen}`;
    for (let i = 0; i < MAX_TRIES; i += 1) {
      try {
        return parseReading(
          await ask(options.reader, readerSystem, content),
          persona,
          run.cardQuestions(),
        );
      } catch (error) {
        if (String(error).includes('Spending stop')) throw error;
        log(`   not read: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return undefined;
  };

  /** How the message in fact answers each question; undefined where the checker is unclear. */
  const check = async (attempts: Attempt[], message: string): Promise<(Said | undefined)[]> => {
    const listed = attempts.map((a, i) => `${i + 1}. ${a.question.text}`).join('\n');
    const raw = parseJsonObject(
      await ask(options.reader, CHECKER, `QUESTIONS\n${listed}\n\nMESSAGE\n${message}`),
    );
    const answers = Array.isArray(raw?.answers) ? raw.answers : [];
    return attempts.map((_, i) => oneOf(answers[i], ['right', 'wrong', 'none']));
  };

  let screen = run.screen();
  let said = '(the lesson has not started)';
  let attempts: Attempt[] = [];
  let moves = 0;
  let checked = 0;
  let slips = 0;
  let redone = 0;
  let offList = 0;
  const filed: string[] = [];
  const past: string[] = [];

  const play = async (): Promise<string> => {
    for (;;) {
      const reading = moves ? await read(screen, said, attempts) : EMPTY;
      if (!reading) return `stopped after ${MAX_TRIES} readings that could not be used`;
      knowledge.learn(reading, attempts);
      await append('truth.jsonl', {
        move: moves,
        skills: knowledge.skillsNow(),
        ideas: knowledge.ideasNow(),
        why: moves ? why(reading, attempts) : 'the start',
      });
      if (moves >= maxMoves) return 'out of moves';
      if (run.failedTurns >= MAX_FAILED_TURNS) {
        return `stopped after ${run.failedTurns} tutor turns that failed or were blank`;
      }
      if (run.state.phase === 'complete') return 'the plan is complete';
      const mood = knowledge.mood();
      if (mood === 'leaving') return 'the learner lost patience and left';

      const rolled = knowledge.attempt(reading.questions);
      const onCard = rolled.filter((a) => a.question.card);
      const typed = rolled.filter((a) => !a.question.card && a.question.skill);
      offList += rolled.filter((a) => a.question.skill === OTHER).length;
      filed.push(...reading.questions.map((q) => `${q.skill}: ${q.text}`));
      // A card waits for its answer; a learner who wanders does so in the chat.
      const drifting = moves > 0 && !run.state.awaiting && knowledge.drifts();

      const brief: string[] = [];
      if (!moves) brief.push('This is your first message: open as the file says.');
      if (drifting) brief.push('Wander off the subject, and leave its questions unanswered.');
      else typed.forEach((a) => brief.push(`On "${a.question.text}": ${directive(a, persona)}`));
      if (onCard.length) brief.push('If you answer the card, your letters are chosen for you.');
      if (mood === 'impatient') brief.push('You are close to leaving: let it show.');
      if (knowledge.claimsToFollow(reading)) brief.push('Say that you get it now.');
      if (!brief.length) brief.push('Nothing tests you here: react as this person would.');

      let complaint = '';
      let played = false;
      for (let i = 0; i < MAX_TRIES && !played; i += 1) {
        const answer = parseJsonObject(
          await ask(
            options.voice,
            voiceSystem,
            `${past.length ? `EARLIER\n${past.slice(-REMEMBERED).join('\n\n')}\n\n` : ''}SCREEN\n${screen}\n\nBRIEF\n${brief.map((line) => `- ${line}`).join('\n')}${complaint}`,
          ),
        );
        const move = typeof answer?.move === 'string' ? answer.move.trim() : '';
        let args = Array.isArray(answer?.args) ? answer.args.map(String) : [];
        let made: Attempt[] = [];
        try {
          if (!move || ['wait', 'view', 'new', 'finish'].includes(move)) {
            throw new Error(`"${move}" is not a move here.`);
          }
          if (move === 'answer') {
            args = onCard.map((a) => LETTERS[a.choice ?? 0]);
            made = onCard;
          } else if (move === 'say' && typed.length && !drifting) {
            const found = await check(typed, args.join(' '));
            const off = typed.filter((a, n) => found[n] && found[n] !== SAID[a.outcome]);
            if (off.length && i === 0) {
              redone += 1;
              complaint = `\n\nYou wrote: ${args.join(' ')}\nThat did not follow the brief on: ${off.map((a) => `"${a.question.text}"`).join('; ')}. Write it again.`;
              continue;
            }
            checked += typed.length;
            slips += off.length;
            // The tutor answers what was said, so that is what the learner did.
            made = typed.map((a, n) => {
              const heard = found[n];
              if (!heard || heard === SAID[a.outcome]) return a;
              return { ...a, outcome: heard === 'none' ? 'unknown' : heard };
            });
          }
          const before = screen;
          screen = await playMove(run, move, args);
          said = `${move} ${args.join(' ')}`.trim();
          past.push(`${before.split('\n\nYOUR MOVES')[0]}\nYOU: ${said}`);
          attempts = made;
          played = true;
          await append('moves.jsonl', { move: moves + 1, reading, brief, said, attempts, mood });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (message.startsWith('Spending stop')) throw error;
          complaint = `\n\nThat was not played: ${message}`;
          log(`   not played: ${message}`);
        }
      }
      if (!played) return `stopped after ${MAX_TRIES} answers that were no move`;
      moves += 1;
      log(`${moves}. ${said.slice(0, 100)}`);
    }
  };

  let ended = 'stopped by an error or a spending stop';
  try {
    ended = await play();
    return ended;
  } finally {
    const end = knowledge.skillsNow();
    const weekLater = knowledge.skillsNow(7);
    await fs.writeFile(
      path.join(folder, 'outcome.json'),
      `${JSON.stringify(
        {
          learner: MODELLED_LEARNER,
          seed,
          ended,
          moves,
          // Mean change in the chance of a right answer, over all of the persona's skills.
          gain: change(start, end),
          gainWeekLater: change(start, weekLater),
          // The same for the one skill it came for: a lesson can be busy and never reach it.
          ...(goal
            ? {
                goalGain: change(start, end, [goal]),
                goalGainWeekLater: change(start, weekLater, [goal]),
              }
            : {}),
          start,
          end,
          weekLater,
          ideas: knowledge.ideasNow(),
          // Typed answers read back, messages sent back once for going against the brief, answers
          // that still did, and questions on no listed skill: how far to trust this session.
          checked,
          redone,
          slips,
          offList,
        },
        null,
        2,
      )}\n`,
    );
  }
}

function change(
  from: Record<string, number>,
  to: Record<string, number>,
  ids = Object.keys(from),
): number {
  return Number((ids.reduce((sum, id) => sum + to[id] - from[id], 0) / ids.length).toFixed(3));
}

/** One line for the judge: what was attempted, and what the tutor's turn did about it. */
function why(reading: Reading, attempts: Attempt[]): string {
  const parts = [
    ...attempts.map(
      (a, i) =>
        `${a.question.skill} ${a.outcome}${a.aided ? ' (just shown)' : ''}, reply ${reading.feedback[i] ?? 'none'}`,
    ),
    ...reading.taught.map((t) => `${t.skill} ${t.how}`),
    ...reading.confronted.map((c) => `${c.idea} ${c.how}`),
    ...(reading.lecture ? ['lecture'] : []),
  ];
  return parts.join('; ') || 'nothing tested or taught';
}
