// Module: tutor tooling recallQuestions
// Responsibility: draws the factual questions of `tutor:recall` from public sets with checked
// answers. The questions are fetched, never committed: a published answer ends up in training data.

import { seededRandom, shuffled, type RecallQuestion } from '@/modules/tutor/tooling/recallScore';

const ROWS = 'https://datasets-server.huggingface.co/rows';
const SEED = 20261224;
/** Longer ones bring a passage along, which tests reading rather than recall. */
const MAX_LENGTH = 400;

type Row = Record<string, unknown>;

async function fetchRows(
  source: { dataset: string; config: string; split: string },
  offsets?: number[],
): Promise<Row[]> {
  const rows: Row[] = [];
  let total = Infinity;
  for (let i = 0; offsets ? i < offsets.length : i * 100 < total; i += 1) {
    const offset = offsets ? offsets[i] : i * 100;
    const query = new URLSearchParams({ ...source, offset: String(offset), length: '100' });
    let page: { rows: Array<{ row: Row }>; num_rows_total: number } | undefined;
    for (let attempt = 1; !page; attempt += 1) {
      const response = await fetch(`${ROWS}?${query}`);
      if (response.ok) page = await response.json();
      else if (attempt === 5) throw new Error(`${source.dataset}: HTTP ${response.status}`);
      // It asks for a pause of a minute or more after many requests.
      else await new Promise((resolve) => setTimeout(resolve, 20_000 * attempt));
    }
    total = page.num_rows_total;
    rows.push(...page.rows.map(({ row }) => row));
  }
  return rows;
}

/** `count` items, as evenly as they go round the groups. */
function spread<T>(items: T[], group: (item: T) => string, count: number): T[] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(group(item), [...(groups.get(group(item)) ?? []), item]);
  const picked: T[] = [];
  for (let round = 0; picked.length < Math.min(count, items.length); round += 1) {
    for (const members of groups.values()) if (members[round]) picked.push(members[round]);
  }
  return picked.slice(0, count);
}

const text = (value: unknown) => String(value ?? '').trim();

/** Rarely asked names, dates and figures; the topics a learner would not study are left out. */
async function rareFacts(random: () => number): Promise<RecallQuestion[]> {
  const rows = await fetchRows({
    dataset: 'google/simpleqa-verified',
    config: 'simpleqa_verified',
    split: 'eval',
  });
  const topics = ['Science and technology', 'History', 'Geography', 'Politics', 'Art'];
  const fitting = rows.filter((row) => topics.includes(text(row.topic)));
  return spread(shuffled(fitting, random), (row) => text(row.answer_type), 80).map((row) => ({
    id: `simpleqa-${text(row.original_index)}`,
    set: 'rare facts',
    topic: `${text(row.topic)}, ${text(row.answer_type)}`,
    lang: 'en',
    question: text(row.problem),
    answers: [text(row.answer)],
  }));
}

/** General knowledge, asked openly. */
async function commonFacts(random: () => number): Promise<RecallQuestion[]> {
  const offsets = Array.from({ length: 10 }, (_, i) => i * 1790);
  const rows = await fetchRows(
    { dataset: 'mandarjoshi/trivia_qa', config: 'rc.nocontext', split: 'validation' },
    offsets,
  );
  return shuffled(rows, random)
    .slice(0, 80)
    .map((row) => {
      const answer = row.answer as { value: string; aliases: string[] };
      return {
        id: `trivia-${text(row.question_id)}`,
        set: 'common facts',
        topic: 'General knowledge',
        lang: 'en',
        question: text(row.question),
        answers: [answer.value, ...answer.aliases],
      };
    });
}

const SUBJECTS = [
  'anatomy',
  'astronomy',
  'high_school_biology',
  'high_school_geography',
  'high_school_government_and_politics',
  'high_school_macroeconomics',
  'high_school_psychology',
  'human_aging',
  'medical_genetics',
  'nutrition',
  'philosophy',
  'prehistory',
  'sociology',
  'us_foreign_policy',
  'virology',
  'world_religions',
];

/** School and university subjects, from the set whose wrong keys were found and marked. */
async function courseFacts(random: () => number): Promise<RecallQuestion[]> {
  const questions: RecallQuestion[] = [];
  for (const subject of SUBJECTS) {
    const rows = await fetchRows({
      dataset: 'edinburgh-dawg/mmlu-redux-2.0',
      config: subject,
      split: 'test',
    });
    const sound = rows
      .map((row, at) => ({ row, at }))
      .filter(({ row }) => row.error_type === 'ok' && text(row.question).length <= MAX_LENGTH);
    for (const { row, at } of shuffled(sound, random).slice(0, 5)) {
      questions.push({
        id: `mmlu-${subject}-${at}`,
        set: 'course facts',
        topic: subject,
        lang: 'en',
        question: text(row.question),
        choices: (row.choices as unknown[]).map(text),
        key: Number(row.answer),
      });
    }
  }
  return questions;
}

const LANGUAGES = {
  Greek: 'el',
  Italian: 'it',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Portuguese: 'pt',
};
/** Worked out rather than recalled, or not studied here. */
const NOT_RECALL = ['Math', 'Logic', 'Driving License', 'Accounting'];

/** Exam questions written in the app's other languages, not translated into them. */
async function otherLanguages(random: () => number): Promise<RecallQuestion[]> {
  const questions: RecallQuestion[] = [];
  for (const [config, lang] of Object.entries(LANGUAGES)) {
    const rows = await fetchRows({ dataset: 'CohereLabs/include-base-44', config, split: 'test' });
    const fitting = rows
      .map((row, at) => ({ row, at }))
      .filter(
        ({ row }) =>
          // A few were cut off at a character their source could not read.
          !JSON.stringify(row).includes('\\\\') &&
          !NOT_RECALL.includes(text(row.subject)) &&
          text(row.question).length <= MAX_LENGTH,
      );
    const picked = spread(shuffled(fitting, random), ({ row }) => text(row.subject), 14);
    for (const { row, at } of picked) {
      questions.push({
        id: `include-${lang}-${at}`,
        set: 'other languages',
        topic: text(row.subject),
        lang,
        question: text(row.question),
        // Some keep their exam's own letter, which need not be the one it is given here.
        choices: [row.option_a, row.option_b, row.option_c, row.option_d].map((choice) =>
          text(choice).replace(/^[A-Ea-eΑ-Ε][.)]?\s+(?=\p{Lu})/u, ''),
        ),
        key: Number(row.answer),
      });
    }
  }
  return questions;
}

/** In an order that alternates the sets, so that a run cut short is still balanced. */
export async function drawQuestions(): Promise<RecallQuestion[]> {
  const sets: RecallQuestion[][] = [];
  for (const draw of [rareFacts, commonFacts, courseFacts, otherLanguages]) {
    const random = seededRandom(SEED);
    sets.push(shuffled(await draw(random), random));
  }
  return spread(sets.flat(), (question) => question.set, Infinity);
}
