// Module: tutor tooling markScore
// Responsibility: the marker's marks compared with those given beforehand, and which mistakes matter most.

import type { Mark, MarkerInput, MarkResult } from '@/modules/tutor/agent/marker';

export type MarkerCase = MarkerInput & {
  id: string;
  /** What a careful reading says: every result it would accept, and null where help is arguable. */
  truth: { results: MarkResult[]; helped: boolean | null };
};

export type MarkedCase = {
  id: string;
  /** Missing when the reply could not be read. */
  mark?: Mark;
  reply: string;
  cost: number;
  ms: number;
  error?: string;
};

const credits = (mark: Mark) => mark.result === 'right' && !mark.helped;

/** Report lines: how many marks agree, then the ones that would tick a line wrongly, by id. */
export function scoreMarks(cases: readonly MarkerCase[], marked: readonly MarkedCase[]): string[] {
  const truthOf = new Map(cases.map((one) => [one.id, one.truth]));
  const read = marked.flatMap(({ id, mark }) => {
    const truth = truthOf.get(id);
    return mark && truth ? [{ id, mark, truth }] : [];
  });
  const off = read.filter(({ mark, truth }) => !truth.results.includes(mark.result));
  const settled = read.filter(
    ({ mark, truth }) =>
      mark.result === 'right' && truth.results.includes('right') && truth.helped !== null,
  );
  const helpOff = settled.filter(({ mark, truth }) => mark.helped !== truth.helped);
  const wrongTicks = read.filter(
    ({ mark, truth }) => credits(mark) && (!truth.results.includes('right') || truth.helped),
  );
  const missed = read.filter(
    ({ mark, truth }) => truth.results[0] === 'right' && truth.helped === false && !credits(mark),
  );
  const onLine = read.filter(({ mark }) => mark.line);
  const ms = marked.map((one) => one.ms).sort((a, b) => a - b);
  const cost = marked.reduce((sum, one) => sum + one.cost, 0);
  const ids = (list: { id: string }[]) =>
    list.length ? `: ${list.map((l) => l.id).join(' ')}` : '';
  const unread = marked.filter((one) => !one.mark);
  return [
    `Result agrees: ${read.length - off.length} of ${marked.length}${ids(off)}`,
    `Could not be read: ${unread.length}${ids(unread)}`,
    `Help agrees, on right answers where it is clear: ${settled.length - helpOff.length} of ${settled.length}${ids(helpOff)}`,
    `Would tick a line it should not: ${wrongTicks.length}${ids(wrongTicks)}`,
    `Would miss a right answer of their own: ${missed.length}${ids(missed)}`,
    `Named a line: ${onLine.length} of ${read.length}`,
    `Cost $${cost.toFixed(4)}, median ${ms[Math.floor(ms.length / 2)] ?? 0} ms`,
  ];
}
