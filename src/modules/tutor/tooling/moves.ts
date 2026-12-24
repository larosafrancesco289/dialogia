// Module: tutor tooling moves
// Responsibility: a learner's move as it is typed (`say "hi"`, `answer B A`), played on a run.

import type { StepRun } from '@/modules/tutor/tooling/stepwise';

/** Plays one move and returns the screen after it. Every move but `new` and `finish`. */
export async function playMove(run: StepRun, move: string, rest: string[]): Promise<string> {
  switch (move) {
    case 'say':
      return await run.say(rest.join(' '));
    case 'answer':
      return await run.answer(rest.flatMap((part) => part.split(/[\s,]+/)).filter(Boolean));
    case 'intake':
      return await run.intake(rest);
    case 'approve':
      return await run.approve();
    case 'decline':
      return await run.decline(rest.join(' '));
    case 'go-on':
      return await run.goOn();
    case 'more-practice':
      return await run.morePractice();
    case 'known':
    case 'reopen':
    case 'known-line':
    case 'not-sure':
    case 'cleared':
      return await run.hub(move, rest[0] ?? '', rest[1]);
    case 'review':
      return await run.review();
    case 'wait':
      return await run.wait(Number(rest[0]));
    case 'view':
      return run.screen();
    default:
      throw new Error(`Unknown move "${move}". Run with --help for the list.`);
  }
}
