import { resolveTutorFlags, type TutorFlags, type TutorPhase } from '@/modules/tutor/engine';

export { resolveTutorFlags, type TutorFlags };

/** What each learner-facing tutor surface may show under a set of flags. */
export type TutorAffordances = {
  /** The checklist: its counts, its lines and the answers behind them. */
  showMastery: boolean;
  /** "I know this" and "Not sure about this one": correcting the checklist. */
  correctMastery: boolean;
  /** Edit plan, "More practice first", and the chapter break's "Edit plan". */
  revisePlan: boolean;
};

export function tutorAffordances(flags: TutorFlags): TutorAffordances {
  return {
    showMastery: flags.learnerModelVisible,
    correctMastery: flags.learnerModelEditable,
    revisePlan: flags.planEditable,
  };
}

export type SeamChoices = {
  /** "Go on: …": follows the plan, so it needs only a next topic to go to. */
  goOn: boolean;
  /** "More practice first" (reopens the topic) and "Edit plan" both change the plan. */
  negotiate: boolean;
};

/** What a live chapter break offers, under the flags and the session's phase. */
export function seamChoices(
  affordances: TutorAffordances,
  seam: { phase: TutorPhase; hasNext: boolean },
): SeamChoices {
  return {
    goOn: seam.phase === 'interlude' && seam.hasNext,
    negotiate: affordances.revisePlan,
  };
}
