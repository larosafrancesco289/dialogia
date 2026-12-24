// The mock's tutor: a short lesson on equations, played by the real protocol. A request that
// offers the tutor's tools gets it, from any mock model. It reads where the lesson is from
// the last thing the learner did, as the app words it in the transcript, and makes one
// mistake (a topic that does not exist) that it has to correct from the tool's answer.

type Message = { role: string; content?: unknown };
export type ToolCall = { name: string; args: Record<string, unknown> };
export type TutorRound = { text: string; calls: ToolCall[] };

const PLAN = {
  goal: 'Solve linear equations',
  topics: [
    { id: 'inverse', name: 'Inverse operations', objectives: ['Undo an operation'] },
    {
      id: 'one-step',
      name: 'One-step equations',
      objectives: ['Solve x + a = b'],
      prerequisites: ['inverse'],
    },
  ],
};

const FIRST_QUIZ = [
  { question: 'What undoes adding 3?', choices: ['Subtracting 3', 'Adding 3'], correct: 0 },
  { question: 'What undoes doubling?', choices: ['Doubling again', 'Halving'], correct: 1 },
];
const SECOND_QUIZ = [
  { question: 'What undoes halving?', choices: ['Doubling', 'Halving again'], correct: 0 },
  { question: 'What undoes subtracting 5?', choices: ['Subtracting 5', 'Adding 5'], correct: 1 },
];

const say = (text: string, ...calls: ToolCall[]): TutorRound => ({ text, calls });
const call = (name: string, args: Record<string, unknown>): ToolCall => ({ name, args });

const TUTOR_TOOLS = ['ask_intake', 'propose_plan', 'give_quiz', 'complete_topic'];

/** Whether the app is asking for a tutor's reply. */
export const isLesson = (tools: Array<{ function?: { name?: string } }> = []) =>
  tools.some((tool) => TUTOR_TOOLS.includes(tool.function?.name ?? ''));

export function tutorRound(messages: Message[], textOf: (content: unknown) => string): TutorRound {
  const at = messages.map((message) => message.role).lastIndexOf('user');
  // The app's notes for the tutor come first in the message, in a tag of their own.
  const said = textOf(messages[at]?.content).split('</tutor_state>').at(-1)!.trimStart();
  const round = messages.slice(at + 1).filter(({ role }) => role === 'assistant').length + 1;

  if (said.startsWith('Answered the opening')) {
    return say('Here is a plan for you.', call('propose_plan', PLAN));
  }
  if (said.startsWith('Approved the plan')) {
    return say('Every operation has one that undoes it.', call('give_quiz', { items: FIRST_QUIZ }));
  }
  if (said.startsWith('Answered the quiz: 1 of 2')) {
    return say('Halving undoes doubling. Try two more.', call('give_quiz', { items: SECOND_QUIZ }));
  }
  if (said.startsWith('Answered the quiz: 2 of 2')) {
    return say('Both right. In your own words: how do you undo dividing by 4?');
  }
  // Right once in the quiz, and now again: the topic can close, before the mark is in.
  if (said.startsWith('You multiply by 4')) {
    if (round === 1) {
      return say(
        'You can undo any step now.',
        call('complete_topic', { topicId: 'no-such-topic' }),
      );
    }
    if (round === 2) return say('', call('complete_topic', {}));
    return say('That closes inverse operations.');
  }
  if (said.startsWith('Going on: ')) return say('To solve x + 3 = 7, undo the adding.');
  return say(
    'Two questions first.',
    call('ask_intake', {
      questions: [
        { question: 'When is the test?', options: [{ label: 'This week' }, { label: 'Later' }] },
        {
          question: 'What do you know already?',
          options: [{ label: 'Nothing yet' }, { label: 'Some algebra' }],
        },
      ],
    }),
  );
}

/** The app's own request to mark an answer: it finds every one right, and the learner's own. */
export const markAnswer = (asked: string) =>
  asked.startsWith('CHECKLIST')
    ? JSON.stringify({ line: 's1', result: 'right', helped: false, mixups: [], tested: [] })
    : undefined;
