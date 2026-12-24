// Module: tutor engine tool definitions
// Responsibility: the tutor tools, and their argument schemas and descriptions as the model reads them.

import { z } from 'zod';
import type { ToolDefinition } from '@/lib/transport/contracts';
import { toJsonSchema } from '@/lib/schemas/jsonSchema';
import type { TutorToolName } from '@/modules/tutor/engine/commands';
import { BUDGETS, LIMITS } from '@/modules/tutor/engine/rules';

export const TUTOR_TOOL_NAMES: readonly TutorToolName[] = [
  'ask_intake',
  'give_diagnostic',
  'propose_plan',
  'give_quiz',
  'complete_topic',
  'start_topic',
];

/** Tools that put a card in front of the learner; the turn ends until they respond. */
export const TOOL_ENDS_TURN: Record<TutorToolName, boolean> = {
  ask_intake: true,
  give_diagnostic: true,
  propose_plan: true,
  give_quiz: true,
  complete_topic: false,
  start_topic: false,
};

const topicId = z.string().describe('Topic id exactly as shown in [brackets] in the tutor state.');

/**
 * A model writes these fields in this order, so the order matters: the answer is
 * reached before any choice exists, and the choices exist before one is marked.
 */
const choiceItem = z.object({
  question: z.string().min(1),
  explanation: z
    .string()
    .describe(
      'Shown to the learner after they answer: how the answer is reached, in one or two sentences, and the answer itself. The choices follow from it.',
    ),
  choices: z.array(z.string().min(1)).min(LIMITS.choices.min).max(LIMITS.choices.max),
  correct: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(LIMITS.choices.max - 1),
    )
    .min(1)
    .describe(
      '0-based indexes of every choice that is right, two that come to the same thing included. A card needs exactly one, so with more it comes back to you to fix. The engine grades with it; it is never shown back to you.',
    ),
});

export const ARGS = {
  ask_intake: z.object({
    title: z.string().optional(),
    questions: z
      .array(
        z.object({
          question: z.string().min(1),
          category: z.string().optional().describe('Short label, e.g. Goal, Background, Time.'),
          allowMultiple: z.boolean().optional(),
          options: z
            .array(z.object({ label: z.string().min(1), description: z.string().optional() }))
            .min(LIMITS.intakeOptions.min)
            .max(LIMITS.intakeOptions.max),
        }),
      )
      .min(LIMITS.intakeQuestions.min)
      .max(LIMITS.intakeQuestions.max),
  }),
  give_diagnostic: z.object({
    topic: z.string().min(1).describe('What the diagnostic probes, in a few words.'),
    items: z
      .array(
        choiceItem.extend({
          topicId: topicId
            .optional()
            .describe('Plan topic this item probes. Only when a plan exists.'),
        }),
      )
      .min(LIMITS.diagnosticItems.min)
      .max(LIMITS.diagnosticItems.max),
  }),
  propose_plan: z.object({
    goal: z.string().min(1),
    subject: z
      .string()
      .optional()
      .describe(
        'The subject in a word or two, e.g. Probability, Rust. The exact subject of an earlier tutor chat when this plan continues it.',
      ),
    rationale: z
      .string()
      .optional()
      .describe('Why this plan, in one or two sentences for the learner.'),
    topics: z
      .array(
        z.object({
          id: z
            .string()
            .optional()
            .describe('Reuse an existing topic id to keep its progress. Omit for a new topic.'),
          name: z.string().min(1),
          description: z.string().optional(),
          objectives: z
            .array(z.string().min(1))
            .min(LIMITS.objectives.min)
            .max(LIMITS.objectives.max)
            .describe(
              'The checklist the learner sees: 2 or 3 things they will be able to do, each one short, checkable by a single question, and in teaching order. The app ticks one after two right answers of their own.',
            ),
          prerequisites: z
            .array(z.string())
            .optional()
            .describe('Ids or names of other topics in this proposal that must come first.'),
          mixups: z
            .array(
              z.object({
                belief: z
                  .string()
                  .min(1)
                  .describe('Written to the learner as what they thought: "You thought ...".'),
                shown: z
                  .boolean()
                  .optional()
                  .describe('true when their answers so far already show it.'),
              }),
            )
            .max(LIMITS.mixups.max)
            .optional()
            .describe(
              'Mistaken beliefs people new to this topic commonly hold, the likeliest first, with any this learner has shown. The app has each one tested; the learner sees one only once they have shown it.',
            ),
          carriedFrom: z
            .object({
              chatId: z.string().min(1).describe('The chat id in [brackets] in the tutor state.'),
              topic: z.string().min(1).describe('The topic name as listed under that chat.'),
            })
            .optional()
            .describe(
              `Only when this topic covers the same ground as one the learner already studied in another tutor chat listed in the tutor state; each earlier topic carries to one topic here.`,
            ),
        }),
      )
      .min(LIMITS.planNodes.min)
      .max(LIMITS.planNodes.max)
      .describe('In teaching order.'),
    goalSkill: z
      .string()
      .optional()
      .describe(
        'The one objective in this plan that is what the learner came for, word for word. The app sees that they try it early.',
      ),
  }),
  give_quiz: z.object({
    title: z.string().optional(),
    items: z
      .array(
        choiceItem.extend({
          objective: z
            .string()
            .optional()
            .describe(
              'Number of the objective of its topic that this item tests, as the tutor state lists them.',
            ),
        }),
      )
      .min(LIMITS.quizItems.min)
      .max(LIMITS.quizItems.max),
    topicId: topicId
      .optional()
      .describe(
        'Defaults to the topic in progress. Give a topic already studied (done, or listed as due for a refresher) for a short refresher on it.',
      ),
  }),
  complete_topic: z.object({
    how: z
      .enum(['mastered', 'skipped'])
      .default('mastered')
      .describe(
        'skipped: only when the learner asked to skip this very topic, not because they know what it builds on.',
      ),
    note: z.string().optional().describe('One line on how the topic went.'),
    topicId: topicId.optional().describe('Defaults to the current topic.'),
  }),
  start_topic: z.object({ topicId }),
} satisfies Record<TutorToolName, z.ZodTypeAny>;

const DESCRIPTIONS: Record<TutorToolName, string> = {
  ask_intake: `Show the learner a short intake card (${LIMITS.intakeQuestions.min}-${LIMITS.intakeQuestions.max} multiple-choice questions) about their goal, background, and constraints. Use at the start, before any plan, when you cannot infer these from the chat. Always include a "complete beginner" option when asking about prior knowledge. Do not use once a plan exists. Ends your turn: the learner answers on the card.`,
  give_diagnostic: `Show a short multiple-choice pre-assessment (${LIMITS.diagnosticItems.min}-${LIMITS.diagnosticItems.max} items) to check prior knowledge before planning, or before the next topic at a chapter break. The app scores it. Use before the first plan when they name a weak spot, claim knowledge worth checking, or say too little to place them; skip it for a complete beginner. Cover the ideas the goal needs, not only the weak spot they named, and give no more than two items to one belief. Each wrong choice should be the one a specific mistaken belief picks, so their picks show what they believe. At most ${BUDGETS.diagnosticsPerSession} per session. Ends your turn.`,
  propose_plan: `Propose a learning plan, or a revision: the goal and ${LIMITS.planNodes.min}-${LIMITS.planNodes.max} topics in teaching order, each with its objectives, prerequisites and likely mix-ups. Closes an unanswered intake, so propose when they would rather skip the questions. The learner approves or declines the card; nothing changes until they approve. In a revision, reuse topic ids and the wording of objectives to keep what they have shown. Propose at seams (after intake, at a chapter break, when the plan is done, or when asked), not mid-explanation. Ends your turn.`,
  give_quiz: `Show a multiple-choice quiz (${LIMITS.quizItems.min}-${LIMITS.quizItems.max} items) on the current topic. The app grades each answer and marks it on the objective you name. Several items on one objective count as one try, so spread them. A typed answer shows more, so use a quiz when they ask for one or to check several objectives at once. At most ${BUDGETS.quizzesPerTopic} per topic. With topicId, a refresher on a topic already studied, which stays done; one per topic per sitting, and it spends no budget. Ends your turn.`,
  complete_topic: `Close the current topic. With how "mastered", when the tutor state says every line of it is shown or has been tried enough. It does not start the next topic: the learner sees a chapter break and chooses what comes next, so do not call start_topic in the same reply. Does not end your turn.`,
  start_topic: `Start a topic whose prerequisites are done. Use at a chapter break, in a later reply than the one that completed the topic, when the learner says in chat that they want to go on (they may also press Go on themselves). Returns the topic's objectives. Does not end your turn.`,
};

export const TUTOR_TOOLS: Record<TutorToolName, ToolDefinition> = Object.fromEntries(
  TUTOR_TOOL_NAMES.map((name) => [
    name,
    {
      type: 'function',
      function: { name, description: DESCRIPTIONS[name], parameters: toJsonSchema(ARGS[name]) },
    },
  ]),
) as Record<TutorToolName, ToolDefinition>;
