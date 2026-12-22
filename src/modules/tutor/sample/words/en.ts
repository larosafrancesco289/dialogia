// The sample lesson's source catalogue, in English: everything the scripted tutor says and
// the replies a visitor chooses from. Kept apart from the tutor's own words, since only
// someone who opens the sample needs it. `script.ts` says which line goes where.

const en = {
  // The question everything turns on
  'open.about':
    'This is a sample lesson. My part was written in advance, so you answer by choosing a reply. The plan, the quiz and the estimates work as they do in a real lesson.',
  'open.question':
    'Here is the question: **why is it warmer in summer than in winter?** Choose what you really think. A wrong idea is a good place to start.',
  'reply.distance': 'The Earth is closer to the Sun in summer.',
  'reply.tilt': 'It’s because the Earth is tilted.',
  'reply.unsure': 'I’m not sure.',

  // The plan, shaped by that answer
  'plan.distance':
    'Many people would say the same, and it makes sense: a fire feels hotter up close. Let’s test it. Here is a short plan that starts with that idea.',
  'plan.tilt':
    'The tilt is the right place to look. The harder part is what the tilt does, so that is where the plan starts.',
  'plan.unsure':
    'That’s fine. Most of us heard an answer once and never had to check it. Here is a short plan.',
  'plan.change': 'In a real lesson you can change the plan before you approve it.',
  'plan.goal': 'Be able to explain why there are seasons',
  'plan.warm': 'What makes summer warm',
  'plan.warm.distance': 'Check whether distance from the Sun can explain the seasons',
  'plan.warm.height': 'Explain how the height of the Sun changes how much it warms the ground',
  'plan.days': 'Long days and short days',
  'plan.days.why': 'Explain why summer days are longer than winter days',
  'plan.world': 'Seasons around the world',
  'plan.world.equator': 'Explain why places on the equator have hardly any seasons',
  'start.distance': 'You said the Earth is closer to the Sun in summer.',
  'start.tilt': 'You said the seasons come from the Earth’s tilt.',
  'start.unsure': 'You said you weren’t sure.',

  // Testing the idea that distance makes summer
  'test.distance': 'Let’s test your idea.',
  'test.unsure':
    'Let’s start with the idea most people reach for: that the Earth is closer to the Sun in summer.',
  'test.australia':
    'When it’s summer in Italy, it’s winter in Australia. Both are on the same Earth, so both are about the same distance from the Sun. What does that tell you?',
  'reply.cannot': 'Then it can’t be the distance. Both would have summer at once.',
  'reply.leans': 'Maybe the half that has summer leans closer to the Sun.',
  'reply.lost': 'I don’t see the problem yet.',

  // For someone who already said the tilt
  'test.tilt':
    'In June the northern half of the Earth leans toward the Sun, and in December it leans away. How does leaning toward the Sun make it warmer there?',
  'reply.closer': 'That half ends up a little closer to the Sun.',
  'reply.higher': 'The Sun climbs higher, so its light lands more directly.',
  'reply.only': 'I only remember that it’s the tilt.',

  // What each of those answers showed
  'seen.says':
    'Right. Distance would warm the whole Earth at once, so it can’t be what makes summer. In fact, the Earth is closest to the Sun in early January, in the middle of Italy’s winter.',
  'seen.note': 'You saw that distance would give Italy and Australia summer at the same time.',
  'closer.says':
    'That’s a clever idea, and a common one. But leaning brings that half closer by only a few thousand kilometres, and the Sun is about 150 million kilometres away. The difference is far too small to feel. In fact, the Earth is closest to the Sun in early January, in the middle of Italy’s winter.',
  'closer.idea':
    'You thought the half that has summer is warmer because it leans closer to the Sun.',
  'lost.says':
    'Let’s take it slowly. If being closer made summer, the whole Earth would get closer together, and everyone would have summer at once. But Australia has winter while Italy has summer. So something else must be different between the two halves.',
  'higher.says':
    'Yes, and that’s the part most people miss. Distance hardly matters: the Earth is closest to the Sun in early January, in the middle of Italy’s winter.',
  'higher.note': 'You explained that a higher Sun sends its light more directly.',
  'only.says':
    'That’s a good start. The tilt matters because it changes how high the Sun climbs in the sky.',

  // The lamp
  'lamp.question':
    'Now try this. Shine a small lamp straight down on a table, then tip it so the light comes in at a slant. It’s the same lamp. What happens to the patch of light?',
  'reply.spreads': 'It spreads out, so each spot gets less light.',
  'reply.same': 'It only moves. The light is just as strong.',
  'spreads.says':
    'Exactly. The high summer Sun is the lamp pointing straight down. The low winter Sun is the lamp at a slant: the same light, spread over more ground.',
  'spreads.note': 'You worked out that slanted light spreads over more ground.',
  'same.says':
    'Look at the shape of the patch. Straight down, it’s a small circle. At a slant, it stretches into a long oval. The same light now covers more of the table, so each spot gets less. The low winter Sun does this to the ground.',
  'same.note': 'You expected slanted light to be as strong as light from straight above.',

  // The quiz
  'quiz.intro':
    'Summer days are longer too, so the ground has more time to warm up. Now two questions on your own.',
  'quiz.tilt': 'Suppose the Earth weren’t tilted at all. What would happen to the seasons?',
  'quiz.tilt.stronger': 'They would be stronger',
  'quiz.tilt.none': 'There would be almost none',
  'quiz.tilt.same': 'Nothing would change',
  'quiz.tilt.why':
    'The Sun would climb to the same height every day of the year, so each place would stay about the same all year.',
  'quiz.january':
    'The Earth is closest to the Sun in early January. Why is it still cold in Italy then?',
  'quiz.january.low': 'The Sun stays low and the days are short',
  'quiz.january.late': 'The warmth takes six months to arrive',
  'quiz.january.away': 'Italy faces away from the Sun all day',
  'quiz.january.why':
    'Being a little closer makes little difference. A low Sun and short days matter much more.',

  // The estimate, which the learner can correct
  'estimate.both': 'Both right, and you did those on your own.',
  'estimate.one': 'One right, and one to look at again. The card shows why.',
  'estimate.none': 'Those were hard. The card shows why for each one.',
  'estimate.cleared': 'I’ve also marked the idea about leaning closer as cleared up.',
  'estimate.now': 'I now put you at **{percent}** on this topic.',
  'estimate.ask':
    'That is an estimate, and I can be wrong: you know things about your own understanding that I can’t see. Does it seem right to you?',
  'reply.agree': 'That seems about right.',
  'reply.tooHigh': 'It feels too high.',
  'reply.tooLow': 'It feels too low.',
  'reply.how': 'How did you get that number?',
  'how.says':
    'Each answer moved it. A right answer in a quiz moves it up a little. Using an idea on something new moves it up more. A wrong answer brings it down. In the {hub} you can open the topic, see every step, and correct it at any time.',
  'how.ask': 'So, does it seem right?',

  // Where it ends
  'agree.on': 'Good, then we agree. Next we would go on to long days and short days.',
  'agree.practice':
    'Good, then we agree. Next we would practice this a little more before moving on.',
  'lowered.says':
    'Noted: it’s {percent} now. How sure you feel counts too, so we would practice this more before moving on.',
  'raised.says':
    'Noted: it’s {percent} now. I would check that with a harder question soon, but your word counts.',
  'end.says':
    'That is the end of the sample. In a real lesson you write your own answers, choose any subject, and can add your own notes.',

  // Something done in the interface that the script did not ask for
  'aside.estimate': 'Noted: it’s {percent} now.',
  'aside.other': 'Noted.',
  'aside.carryOn': 'Let’s carry on from where we were.',
} as const;

export default en;
