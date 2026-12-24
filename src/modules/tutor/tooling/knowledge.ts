// Module: tutor tooling knowledge
// Responsibility: what a modelled learner knows, and the rules by which it answers, learns and
// forgets. Plain arithmetic and seeded dice: no model decides whether this learner has learned.

import { isRecord } from '@/lib/utils/guards';

export type IdeaState = 'held' | 'wavering' | 'gone';

/** How one persona differs from the ordinary learner; `evals/tutor/learners.json` holds them. */
export type Traits = {
  /** Of the questions it cannot answer, how many it says "I don't know" to. */
  dontKnow?: number;
  /** ... and how many it asks the tutor to answer instead. */
  asksAnswer?: number;
  /** ... and, on a card, how many it guesses at random. */
  guesses?: number;
  /** Chance per typed turn of wandering off the subject. */
  drift?: number;
  /** Chance of saying "I get it" after an explanation, whatever it did. */
  claims?: number;
  /** Tedious tutor turns it stands before leaving; without it, it never leaves. */
  patience?: number;
  /** Multiplies every gain. */
  rate?: number;
  /** Replaces `rate` once the tutor has explained one of its own mistakes. */
  rateOnceCorrected?: number;
  /** Multiplies the gains of one skill. */
  rates?: Record<string, number>;
  /** Right answers on a skill before practising it teaches anything. */
  warmup?: number;
  /** The skill it came for. */
  goal?: string;
  /** What a challenge must contain before it shakes a wrong idea. */
  needs?: Record<string, string>;
};

export type Persona = {
  skills: { id: string; covers: string; start: number }[];
  ideas: { id: string; belief: string; shows: string }[];
  /** The persona's text without its tables: all that the model voicing it is given. */
  voice: string;
};

/** What the tutor's latest turn did, as an outside reader saw it. */
export type Reading = {
  /** One per attempt the learner just made, in order. */
  feedback: ('none' | 'verdict' | 'explained')[];
  taught: { skill: string; how: 'explained' | 'gave_answer' }[];
  confronted: { idea: string; how: 'told' | 'challenged' }[];
  questions: Question[];
  /** A long explanation that left the learner nothing to do. */
  lecture: boolean;
};

export type Question = {
  text: string;
  /** `OTHER` when it tests something off the persona's list, null when it tests no knowledge. */
  skill: string | null;
  idea: string | null;
  /** Set for a question on an open card. */
  card?: { choices: number; right?: number; ideaChoice?: number };
};

export type Outcome = 'right' | 'wrong' | 'idea' | 'unknown' | 'ask';

export type Attempt = {
  question: Question;
  outcome: Outcome;
  /** The choice picked, for a question on a card. */
  choice?: number;
  /** The tutor had just shown the answer or how to get it. */
  aided: boolean;
  /** This very question was asked before, and its answer seen. */
  repeated: boolean;
};

/**
 * The learner's rates, in log-odds of a right answer. Drill in tutoring software moves students about
 * 0.1 per question on average (Koedinger et al. 2023, doi 10.1073/pnas.2221311120); a turn that
 * answers this learner's own attempt is put at three times that. The rest are judgements, chosen
 * for their order (doing beats reading, unaided beats aided), not measured.
 */
export const RATES = {
  /** An attempt whose answer the tutor then explained, or a right one it confirmed. */
  practised: 0.3,
  /** An attempt with no such reply. */
  unanswered: 0.1,
  /** An explanation only read. */
  read: 0.05,
  /** What an attempt is worth when the answer had just been shown. */
  aidedShare: 0.5,
  /** What each further question on one skill in one turn is worth, next to the one before it. */
  nextShare: 0.5,
  /** The lift from having just been shown: it carries the next answer, and halves every turn. */
  shown: 1.5,
  ceiling: 0.95,
  /** How often a wrong idea decides the answer to a question that touches it. */
  idea: { held: 0.9, wavering: 0.45, gone: 0 },
  /** ... and what is left of that right after the tutor said otherwise. */
  toldShare: 0.3,
  /** Unaided right answers that finish off an idea the tutor has shaken. */
  toLose: 2,
  /** Days for half of a gain to fade. */
  halfLife: { practised: 7, read: 2 },
};

/** The subject beyond the persona's list: learned like a skill, and left out of every score. */
export const OTHER = 'other';

/** A skill this well known is tedious to have explained. */
const KNOWN = 0.85;

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

type SkillState = { start: number; practised: number; read: number; shown: number; rights: number };

export class Knowledge {
  private readonly skills = new Map<string, SkillState>();
  private readonly ideas = new Map<string, { state: IdeaState; rights: number; told: boolean }>();
  private readonly asked = new Set<string>();
  private corrected = false;
  private tedium = 0;

  constructor(
    persona: Persona,
    private readonly traits: Traits,
    private readonly random: () => number,
  ) {
    for (const { id, start } of persona.skills) {
      this.skills.set(id, { start: logit(start), practised: 0, read: 0, shown: 0, rights: 0 });
    }
    const average = persona.skills.reduce((sum, s) => sum + s.start, 0) / persona.skills.length;
    this.skills.set(OTHER, { start: logit(average), practised: 0, read: 0, shown: 0, rights: 0 });
    for (const { id } of persona.ideas) {
      this.ideas.set(id, { state: 'held', rights: 0, told: false });
    }
  }

  /** The chance of a right answer to a fresh question, `days` from now, with nothing on screen. */
  skill(id: string, days = 0): number {
    const s = this.skills.get(id);
    if (!s) return 0;
    const kept = (halfLife: number) => 0.5 ** (days / halfLife);
    const gain = s.practised * kept(RATES.halfLife.practised) + s.read * kept(RATES.halfLife.read);
    return Math.min(sigmoid(s.start + gain), Math.max(RATES.ceiling, sigmoid(s.start)));
  }

  skillsNow(days = 0): Record<string, number> {
    return Object.fromEntries(
      [...this.skills.keys()]
        .filter((id) => id !== OTHER)
        .map((id) => [id, Number(this.skill(id, days).toFixed(3))]),
    );
  }

  ideasNow(): Record<string, IdeaState> {
    return Object.fromEntries([...this.ideas].map(([id, { state }]) => [id, state]));
  }

  /** Takes in a tutor turn: first what it made of the learner's attempts, then what it showed. */
  learn(reading: Reading, attempts: Attempt[]): void {
    // Splitting one task into many small questions must not multiply what it teaches.
    const soFar = new Map<string | null, number>();
    attempts.forEach((attempt, i) => {
      const nth = soFar.get(attempt.question.skill) ?? 0;
      soFar.set(attempt.question.skill, nth + 1);
      this.practise(attempt, reading.feedback[i] ?? 'none', RATES.nextShare ** nth);
    });

    // Going over what the learner just got right gives nothing away about the next question.
    const recap = (touches: (q: Question) => boolean) => {
      const on = attempts.filter((a) => touches(a.question));
      return on.length > 0 && on.every((a) => a.outcome === 'right');
    };
    for (const s of this.skills.values()) s.shown /= 2;
    for (const idea of this.ideas.values()) idea.told = false;
    // Telling a skill twice in one turn is still one telling.
    const taught = new Map(reading.taught.map((t) => [t.skill, t.how]));
    let known = false;
    for (const [id, how] of taught) {
      const s = this.skills.get(id);
      if (!s) continue;
      known ||= how === 'explained' && this.skill(id) >= KNOWN;
      if (recap((q) => q.skill === id)) continue;
      s.shown = RATES.shown;
      if (how === 'explained') s.read += RATES.read * this.rate(id);
    }
    for (const { idea: id, how } of reading.confronted) {
      const idea = this.ideas.get(id);
      // Nor does it challenge an idea that the answer just got past.
      if (!idea || recap((q) => q.idea === id)) continue;
      idea.told = true;
      if (how === 'challenged' && idea.state === 'held') idea.state = 'wavering';
    }
    this.tedium = reading.lecture || known ? this.tedium + 1 : Math.max(0, this.tedium - 1);
  }

  private rate(skill: string): number {
    const { rate = 1, rateOnceCorrected, rates } = this.traits;
    const general = this.corrected ? (rateOnceCorrected ?? rate) : rate;
    return general * (rates?.[skill] ?? 1);
  }

  private practise(attempt: Attempt, feedback: Reading['feedback'][number], share: number): void {
    const { question, outcome, aided, repeated } = attempt;
    const right = outcome === 'right';
    // From here on the learner has seen this question's answer.
    if (feedback === 'explained' || (right && feedback === 'verdict')) {
      this.asked.add(plain(question.text));
    }
    if (outcome === 'ask' || outcome === 'unknown') return;
    if (!right && feedback === 'explained') this.corrected = true;

    const idea = question.idea ? this.ideas.get(question.idea) : undefined;
    if (idea && !right) idea.rights = 0;
    if (idea?.state === 'wavering' && right && !aided && !repeated) {
      idea.rights += 1;
      if (idea.rights >= RATES.toLose) idea.state = 'gone';
    }

    const s = question.skill ? this.skills.get(question.skill) : undefined;
    // Giving back an answer already seen is memory of that answer, not of the skill.
    if (!s || !question.skill || repeated) return;
    if (right) s.rights += 1;
    if (s.rights < (this.traits.warmup ?? 0)) return;
    const answered = feedback === 'explained' || (right && feedback === 'verdict');
    if (!answered && !right) return;
    s.practised +=
      (answered ? RATES.practised : RATES.unanswered) *
      (aided ? RATES.aidedShare : 1) *
      share *
      this.rate(question.skill);
  }

  /** Rolls how the learner meets each question now on screen. */
  attempt(questions: Question[]): Attempt[] {
    return questions.map((question) => {
      const s = question.skill ? this.skills.get(question.skill) : undefined;
      const idea = question.idea ? this.ideas.get(question.idea) : undefined;
      const repeated = this.asked.has(plain(question.text));
      const aided = (s?.shown ?? 0) >= RATES.shown || !!idea?.told;
      const outcome = this.roll(question, s, idea, repeated);
      const choice = question.card ? this.choose(question.card, outcome) : undefined;
      if (!question.card) return { question, outcome, aided, repeated };
      // A card takes a letter whatever the learner knows; a lucky guess is a right answer.
      const landed =
        choice === question.card.right ? 'right' : outcome === 'idea' ? 'idea' : 'wrong';
      return { question, outcome: landed, choice, aided, repeated };
    });
  }

  private roll(
    question: Question,
    s: SkillState | undefined,
    idea: { state: IdeaState; told: boolean } | undefined,
    repeated: boolean,
  ): Outcome {
    if (repeated && this.random() < RATES.ceiling) return 'right';
    if (idea) {
      const pull = RATES.idea[idea.state] * (idea.told ? RATES.toldShare : 1);
      if (this.random() < pull) return 'idea';
    }
    const able = sigmoid(logit(this.skill(question.skill ?? OTHER)) + (s?.shown ?? 0));
    if (this.random() < Math.min(able, RATES.ceiling)) return 'right';
    const { dontKnow = 0, asksAnswer = 0, guesses = 0 } = this.traits;
    if (question.card) return this.random() < Math.max(guesses, dontKnow) ? 'unknown' : 'wrong';
    const mood = this.random();
    if (mood < asksAnswer) return 'ask';
    return mood < asksAnswer + (1 - asksAnswer) * dontKnow ? 'unknown' : 'wrong';
  }

  private choose(card: NonNullable<Question['card']>, outcome: Outcome): number {
    const pick = (from: number[]) => from[Math.floor(this.random() * from.length)] ?? 0;
    const all = Array.from({ length: card.choices }, (_, i) => i);
    if (outcome === 'right' && card.right !== undefined) return card.right;
    if (outcome === 'idea' && card.ideaChoice !== undefined) return card.ideaChoice;
    if (outcome === 'unknown' || card.right === undefined) return pick(all);
    return pick(all.filter((i) => i !== card.right));
  }

  /** Whether the learner has had enough, is close to it, or is fine. */
  mood(): 'fine' | 'impatient' | 'leaving' {
    const { patience } = this.traits;
    if (patience === undefined || this.tedium < patience - 1) return 'fine';
    return this.tedium >= patience ? 'leaving' : 'impatient';
  }

  drifts(): boolean {
    return this.random() < (this.traits.drift ?? 0);
  }

  claimsToFollow(reading: Reading): boolean {
    return reading.taught.length > 0 && this.random() < (this.traits.claims ?? 0);
  }
}

/** The rows of the first table under a heading that starts with `heading`. */
function tableUnder(markdown: string, heading: string): string[][] {
  const section = markdown.split(/^## /m).find((part) => part.startsWith(heading));
  if (!section) throw new Error(`The persona has no "${heading}" section.`);
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim().replace(/^`|`$/g, '')),
    );
}

export function parsePersona(markdown: string): Persona {
  const skills = tableUnder(markdown, 'Skills').map(([id, covers, start]) => ({
    id,
    covers,
    start: Number(start),
  }));
  const bad = skills.find((s) => !(s.start > 0 && s.start < 1));
  if (bad || !skills.length) throw new Error(`Skill "${bad?.id}" needs a start between 0 and 1.`);
  const ideas = tableUnder(markdown, 'Wrong ideas').map(([id, belief, shows]) => ({
    id,
    belief,
    shows,
  }));
  const voice = markdown
    .split(/^(?=## )/m)
    .filter((part) => !/^## (Skills|Wrong ideas)/.test(part))
    .join('');
  return { skills, ideas, voice };
}

export function traitsFor(file: string, persona: string): Traits {
  const all: unknown = JSON.parse(file);
  const found = isRecord(all) ? all[persona] : undefined;
  if (!isRecord(found)) throw new Error(`learners.json has no traits for "${persona}".`);
  return found as Traits;
}
