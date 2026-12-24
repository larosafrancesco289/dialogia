// Module: tutor tooling learner
// Responsibility: a persona played by a model on the API key: it reads the learner's guide, its
// persona and the screen, answers with one move and its hidden state, and the move is played.

import fs from 'node:fs/promises';
import path from 'node:path';
import type { ModelMessage } from '@/lib/transport/contracts';
import { isRecord } from '@/lib/utils/guards';
import { playMove } from '@/modules/tutor/tooling/moves';
import type { StepRun } from '@/modules/tutor/tooling/stepwise';

/** Asks the learner's model for its next words; resolves to them and what they cost. */
export type LearnerLLM = (messages: ModelMessage[]) => Promise<{ text: string; cost: number }>;

const DICE = 8;
/** Answers in a row that led to no move before the session is ended. */
const MAX_FAILURES = 3;
/** Tutor turns that failed or came out blank before the session is ended. */
const MAX_FAILED_TURNS = 2;

const HOW_TO_ANSWER = `# How you play here

You have no shell and no files; a program plays your moves for you. It has already run \`new\`.
Each message shows you the screen and some dice: use them in order, one for each roll the rules ask
for, instead of \`$RANDOM\`. Answer with one JSON object and nothing else:

{"truth": {"skills": {"<skill>": 0.35}, "ideas": {"<idea>": "held"}, "why": "<one sentence>"},
 "move": "say", "args": ["<message>"]}

- \`truth\` is your hidden state after what the screen just showed you, every skill and idea in it.
  In your first answer it is your starting state. The program writes truth.jsonl from it.
- \`move\` and \`args\` are your next move, as the guide lists them: \`"answer", ["B", "A"]\`,
  \`"intake", ["1:A", "2:B,C"]\`, \`"decline", ["<why>"]\`, \`"go-on", []\`. \`finish\` ends the session;
  no report is needed after it.`;

type LearnerAnswer = { truth: Record<string, unknown>; move: string; args: string[] };

export function parseLearnerAnswer(text: string): LearnerAnswer {
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  const parsed: unknown = JSON.parse(text.slice(Math.max(from, 0), to + 1));
  if (!isRecord(parsed) || typeof parsed.move !== 'string' || !isRecord(parsed.truth)) {
    throw new Error('The answer needs "truth" and "move".');
  }
  const args = Array.isArray(parsed.args) ? parsed.args.map(String) : [];
  return { truth: parsed.truth, move: parsed.move.trim(), args };
}

export type PlayOptions = {
  run: StepRun;
  llm: LearnerLLM;
  /** LEARNER.md and the persona file, as text. */
  guide: string;
  persona: string;
  maxMoves: number;
  random?: () => number;
  log?: (line: string) => void;
};

/** Plays the session until the learner ends it or runs out of moves; resolves to why it ended. */
export async function playLearner(options: PlayOptions): Promise<string> {
  const { run, llm, maxMoves, random = Math.random, log = () => {} } = options;
  const truthFile = path.join(run.dir, 'learner', 'truth.jsonl');
  await fs.mkdir(path.dirname(truthFile), { recursive: true });
  const messages: ModelMessage[] = [
    {
      role: 'system',
      content: [options.guide, options.persona, HOW_TO_ANSWER].join('\n\n---\n\n'),
    },
  ];
  const dice = () => Array.from({ length: DICE }, () => Math.floor(random() * 100)).join(' ');

  let screen = run.screen();
  let moves = 0;
  let failures = 0;
  for (;;) {
    // Before the learner is asked, too: its words cost money as the tutor's do.
    await run.withinBudget();
    const left = maxMoves - moves;
    messages.push({
      role: 'user',
      content: `${screen}\nDICE: ${dice()}\n${left > 0 ? `Moves left: ${left}.` : 'You are out of moves: record your hidden state and finish.'}`,
    });
    const { text, cost } = await llm(messages);
    await run.addLearnerCost(cost);
    messages.push({ role: 'assistant', content: text || '(no answer)' });
    try {
      const answer = parseLearnerAnswer(text);
      const spoken = `${answer.move} ${answer.args.join(' ')}`.trim();
      if (answer.move !== 'finish' && left > 0) {
        if (['wait', 'view', 'new'].includes(answer.move)) {
          throw new Error(`"${answer.move}" is not a move here.`);
        }
        screen = await playMove(run, answer.move, answer.args);
      }
      await fs.appendFile(truthFile, `${JSON.stringify({ move: moves, ...answer.truth })}\n`);
      if (answer.move === 'finish') return 'the learner finished';
      if (left <= 0) return 'out of moves';
      if (run.failedTurns >= MAX_FAILED_TURNS) {
        return `stopped after ${run.failedTurns} tutor turns that failed or were blank`;
      }
      moves += 1;
      failures = 0;
      log(`${moves}. ${spoken.slice(0, 100)}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith('Spending stop')) throw error;
      failures += 1;
      log(`   not played: ${message}`);
      if (failures >= MAX_FAILURES) return `stopped after ${failures} answers that were no move`;
      screen = `That was not played: ${message}\nAnswer again, with the same hidden state.\n`;
    }
  }
}
