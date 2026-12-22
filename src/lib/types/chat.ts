import type { ProviderSort } from '@/lib/models/providerSort';
import type { LearningPlan } from '@/lib/types/learningPlan';
import type { LearnerModel, TutorToolBudget } from '@/lib/types/tutor';
import type { ReasoningEffort, SearchMode } from '@/lib/types/enums';
export type { ReasoningEffort, SearchMode } from '@/lib/types/enums';
export { ReasoningEffortEnum } from '@/lib/types/enums';

export type GenerationSettings = {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  reasoningTokens?: number;
  providerSort?: ProviderSort;
};

/**
 * Display preferences. Global: they are read from `ChatDefaults.ui` through
 * `resolveDisplayPreferences`; the copy each chat carries is legacy.
 */
export type ChatUiSettings = {
  showThinkingByDefault: boolean;
  showStats: boolean;
  showToolCallLog: boolean;
  showDebugRawJson: boolean;
};

export type ChatSearchSettings = {
  enabled: boolean;
  provider: SearchMode;
};

export type TutorSettings = {
  enabled?: boolean;
  defaultModelId?: string;
  /** The chat's model before tutor mode swapped in its own; restored when it ends. */
  modelIdBeforeTutor?: string;
  /**
   * The sample lesson only: where its script has come to. Such a chat is played by the
   * tutor module from words written in advance, and no model ever answers in it.
   */
  sample?: string;
  toolBudget?: TutorToolBudget;
  /**
   * The approved plan from before the tutor's event log.
   * @deprecated legacy: read by the import only.
   */
  learningPlan?: LearningPlan;
  planGenerated?: boolean;
  planGenerationModel?: string;
  disablePlanGeneration?: boolean;
  planEditable?: boolean;
  enableLearnerModel?: boolean;
  learnerModelVisible?: boolean;
  /** Whether the learner may correct the learner model (only meaningful while it is visible). */
  learnerModelEditable?: boolean;
  /**
   * The learner model from before the tutor's event log.
   * @deprecated legacy: read by the import only.
   */
  learnerModel?: LearnerModel;
};

export type ChatFeatures = {
  search: ChatSearchSettings;
  /** Present only while the tutor module is installed. */
  tutor?: TutorSettings;
  /** Long-term memory in this chat; absent means on. */
  memory?: { enabled: boolean };
};

export type ChatSettings = {
  modelId: string;
  system?: string;
  generation: GenerationSettings;
  ui: ChatUiSettings;
  features: ChatFeatures;
};

export type ChatSettingsPatch = {
  modelId?: string;
  system?: string;
  generation?: Partial<GenerationSettings>;
  ui?: Partial<ChatUiSettings>;
  features?: {
    search?: Partial<ChatSearchSettings>;
    tutor?: Partial<TutorSettings>;
    memory?: { enabled: boolean };
  };
};

export type ChatDefaults = {
  modelId?: string;
  system?: string;
  generation?: Partial<GenerationSettings>;
  ui?: Partial<ChatUiSettings>;
  features?: {
    search?: Partial<ChatSearchSettings>;
  };
};

export type Chat = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  settings: ChatSettings;
  folderId?: string; // Optional folder association
};

export type Folder = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  isExpanded: boolean;
  parentId?: string; // Optional for nested folders
};
