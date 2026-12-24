// Module: tutor engine tool answer keys
// Responsibility: the working behind a quiz item's answer key: held against the key, then left behind.

type CheckedItem = { check: { right: boolean }[]; correct: number };

/**
 * What is wrong with the keys by the model's own check of each choice, or
 * undefined. An item whose check is missing has nothing to be held against.
 */
export function answerKeyProblem(items: readonly CheckedItem[]): string | undefined {
  const problems = items.flatMap(({ check, correct }, i) => {
    if (!check.length) return [];
    const right = check.flatMap((entry, choice) => (entry.right ? [choice] : []));
    if (right.length === 0) return [`items.${i}: the check marks no choice right`];
    if (right.length > 1) {
      return [`items.${i}: the check marks choices ${right.join(' and ')} right; only one may be`];
    }
    return right[0] === correct
      ? []
      : [`items.${i}: correct is ${correct}, but the check marks choice ${right[0]} right`];
  });
  return problems.length ? problems.join('; ') : undefined;
}

/**
 * An item without the tutor's private working, which gives the answer away: it
 * reaches neither the saved lesson nor anything the learner can open.
 */
export function withoutWorking<T extends { working?: unknown; check?: unknown }>(
  item: T,
): Omit<T, 'working' | 'check'> {
  const { working: _working, check: _check, ...rest } = item;
  return rest;
}
