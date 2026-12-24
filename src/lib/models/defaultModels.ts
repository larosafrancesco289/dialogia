// Module: models/defaultModels
// Responsibility: Which concrete model new chats and the tutor start with,
// given what the user's providers serve right now.

import {
  DEFAULT_MODEL_PREFERENCE,
  TUTOR_HAIKU,
  TUTOR_MODEL_PREFERENCE,
} from '@/data/curatedModels';
import { isDynamicModelId, resolveFirstAvailableModelId } from '@/lib/models/dynamicDefaults';
import { isBuiltInEndpointId } from '@/lib/transport/endpoints';
import type { ModelDescriptor, ReasoningEffort } from '@/lib/types';

/** Claude Haiku, on OpenRouter or a Claude API key; GPT Luna where Haiku is not served. */
export function resolveDefaultModelId(models: ModelDescriptor[]): string {
  return resolveFirstAvailableModelId(DEFAULT_MODEL_PREFERENCE, models, isBuiltInEndpointId);
}

/**
 * The tutor's model: the one chosen for it, else the same model from another
 * provider, else the tutor's default, else GPT Luna's newest, else what new
 * chats start with. Never a model that is gone.
 */
export function resolveTutorModelId(chosen: string | undefined, models: ModelDescriptor[]): string {
  const elsewhere =
    chosen && !isDynamicModelId(chosen)
      ? models.find(
          (model) => !model.id.includes(':') && bareModelName(model.id) === bareModelName(chosen),
        )?.id
      : undefined;
  const preference = [chosen, elsewhere, ...TUTOR_MODEL_PREFERENCE].filter(
    (id): id is string => !!id,
  );
  return resolveFirstAvailableModelId(preference, models, isBuiltInEndpointId);
}

// A model by name alone: "anthropic/claude-haiku-5.5", its Claude API id
// "anthropic-direct/claude-haiku-5-5", a dated or ":variant" id all read alike.
/** A model's name without its provider or date: the same model on any provider. */
export const bareModelName = (id: string) =>
  id
    .replace(/^[^/]*\//, '')
    .replace(/:.*$/, '')
    .replace(/-\d{8}$/, '')
    .replace(/\./g, '-');

/**
 * The effort a tutor turn runs at when the learner chose none: on Claude Haiku
 * 5.5 the one the tutor is tuned at there, from any provider; otherwise the
 * model's own default.
 */
export function tutorDefaultEffort(modelId: string): ReasoningEffort | undefined {
  return bareModelName(modelId) === bareModelName(TUTOR_HAIKU.id) ? TUTOR_HAIKU.effort : undefined;
}
