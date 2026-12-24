// Module: tutor tooling recallScore
// Responsibility: what a model's answer to a factual question counts as, and what a set of them
// says about two models. No calls to a model here.

export type Verdict = 'right' | 'wrong' | 'unknown';

export type RecallQuestion = {
  id: string;
  /** The public question set it comes from. */
  set: string;
  topic: string;
  lang: string;
  question: string;
  /** Multiple choice: the choices, and the index of the right one. */
  choices?: string[];
  key?: number;
  /** Open questions: every accepted answer, the main one first. */
  answers?: string[];
};

export const LETTERS = 'ABCDEFGHIJ';

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The letter chosen, `?` for not knowing; undefined when the answer is neither. */
export function scoreChoice(text: string, key: number): Verdict | undefined {
  const answer = text.replace(/[*_`().:\s]/g, '');
  if (answer === '?') return 'unknown';
  // Models may answer a Greek question with the Greek capital of the same shape.
  const letter = answer.replace('Α', 'A').replace('Β', 'B').replace('Γ', 'C').replace('Δ', 'D');
  if (letter.length !== 1 || !LETTERS.includes(letter)) return undefined;
  return letter === LETTERS[key] ? 'right' : 'wrong';
}

/** Whether an accepted answer stands in the text word for word. Anything else needs a reader. */
export function namesAnswer(text: string, answers: string[]): boolean {
  const said = ` ${plain(text)} `;
  return answers.some((answer) => {
    // SimpleQA Verified: "120 (acceptable range: anything between 118 and 122)".
    const wanted = plain(answer.replace(/\(acceptable range.*$/i, ''));
    return wanted.length > 0 && said.includes(` ${wanted} `);
  });
}

export type Tally = Record<Verdict, number> & { total: number };

export function tally(verdicts: Verdict[]): Tally {
  const count = (verdict: Verdict) => verdicts.filter((v) => v === verdict).length;
  return {
    right: count('right'),
    wrong: count('wrong'),
    unknown: count('unknown'),
    total: verdicts.length,
  };
}

/** Repeatable random numbers in [0, 1), so that a sample can be drawn again. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * How much more often the first model gives `verdict` than the second on the same questions, in
 * points of a hundred, with the range that holds 95% of resamples of those questions.
 */
export function pairedDifference(
  pairs: Array<[Verdict, Verdict]>,
  verdict: Verdict,
): { points: number; low: number; high: number } {
  const steps = pairs.map(([a, b]) => Number(a === verdict) - Number(b === verdict));
  const mean = (of: () => number) =>
    (100 * steps.reduce((sum) => sum + of(), 0)) / Math.max(steps.length, 1);
  let at = 0;
  const points = mean(() => steps[at++]);
  const random = seededRandom(1);
  const resampled = Array.from({ length: 4000 }, () =>
    mean(() => steps[Math.floor(random() * steps.length)]),
  ).sort((a, b) => a - b);
  return { points, low: resampled[100], high: resampled[3899] };
}
