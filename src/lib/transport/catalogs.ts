// Module: transport/catalogs
// Responsibility: The model list of each kind of provider. Apart from the chat transports
// (`transport/registry`), since the app asks for models as it opens and for replies later.

import { fetchModels as fetchAnthropicModels } from '@/lib/anthropic/models';
import { fetchModels as fetchServerModels } from '@/lib/openaiCompat/models';
import { checkKey, fetchModels as fetchOpenRouterModels } from '@/lib/openrouter/models';
import type { TransportKind } from '@/lib/transport/endpoints';
import type { ModelCatalog } from '@/lib/transport/types';

const CATALOGS: Record<TransportKind, ModelCatalog> = {
  anthropic: { fetchModels: fetchAnthropicModels },
  openrouter: { fetchModels: fetchOpenRouterModels, checkKey },
  'openai-compatible': { fetchModels: fetchServerModels },
};

export const getModelCatalog = (kind: TransportKind): ModelCatalog => CATALOGS[kind];
