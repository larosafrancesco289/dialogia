import type { ReasoningEffort, SearchMode } from '@/lib/types/enums';
import { asNumber, isRecord, readBoolean, readString } from '@/lib/utils/guards';
import { upgradeLegacyBaseSystem } from '@/lib/settings/baseSystem';
import { NATIVE_SEARCH_MODE, ReasoningEffortEnum } from '@/lib/types/enums';

type UnknownRecord = Record<string, unknown>;

type MigrationResult<T> = { next: T; changed: boolean };

const readRecord = (value: unknown): UnknownRecord | undefined =>
  isRecord(value) ? value : undefined;

// 'brave' was the pre-Tavily provider id; everything else is taken at face
// value because the provider registry is open.
const readSearchProvider = (value: unknown): SearchMode | undefined =>
  value === 'brave' ? 'tavily' : typeof value === 'string' && value ? value : undefined;

const readReasoningEffort = (value: unknown): ReasoningEffort | undefined =>
  Object.values(ReasoningEffortEnum).includes(value as ReasoningEffort)
    ? (value as ReasoningEffort)
    : undefined;

// Key order is not a change: a current snapshot saved with its keys in another
// order must not read as one that needs rewriting. Every value `next` holds is
// a primitive, so a nested legacy value on the same key compares unequal.
const sameFlatRecord = (a: UnknownRecord, b: UnknownRecord): boolean => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && Object.is(a[key], b[key]))
  );
};

const compactRecord = <T extends UnknownRecord>(input: T): T | undefined => {
  const entries = Object.entries(input).filter(([, value]) => value !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
};

export function migrateGenSettingsRecord(input: unknown): MigrationResult<unknown> {
  if (!isRecord(input)) return { next: input, changed: false };
  const record = input as UnknownRecord;
  const reasoning = readRecord(record.reasoning);

  const temperature = asNumber(record.temperature);
  const topP = asNumber(record.topP) ?? asNumber(record.top_p);
  const maxTokens = asNumber(record.maxTokens) ?? asNumber(record.max_tokens);
  const reasoningEffort =
    readReasoningEffort(record.reasoningEffort) ??
    readReasoningEffort(record.reasoning_effort) ??
    readReasoningEffort(reasoning?.effort);
  const reasoningTokens =
    asNumber(record.reasoningTokens) ??
    asNumber(record.reasoning_tokens) ??
    asNumber(reasoning?.max_tokens);
  const providerSort = readString(record.providerSort) ?? readString(record.provider_sort);

  const legacySearchWithBrave = readBoolean(record.search_with_brave);
  const searchEnabled =
    readBoolean(record.searchEnabled) ??
    readBoolean(record.search_enabled) ??
    (legacySearchWithBrave ? true : undefined);
  const searchProvider =
    readSearchProvider(record.searchProvider) ??
    readSearchProvider(record.search_provider) ??
    (legacySearchWithBrave ? 'tavily' : undefined);
  const tutorEnabled =
    readBoolean(record.tutorEnabled) ??
    readBoolean(record.tutor_mode) ??
    readBoolean(record.tutor_enabled);

  const next =
    compactRecord({
      temperature,
      topP,
      maxTokens,
      reasoningEffort,
      reasoningTokens,
      providerSort,
      searchEnabled,
      searchProvider: searchProvider ?? (searchEnabled ? 'tavily' : undefined),
      tutorEnabled,
    }) ?? {};

  return { next, changed: !sameFlatRecord(record, next) };
}

/** Lifts any legacy spelling of a chat's settings into the current nested shape. */
export function migrateChatSettingsRecord(input: unknown): unknown {
  if (!isRecord(input)) return input;
  const settings = input as UnknownRecord;

  const generation = readRecord(settings.generation);
  const generationReasoning = readRecord(generation?.reasoning);
  const ui = readRecord(settings.ui);
  const features = readRecord(settings.features);
  const search = readRecord(features?.search);
  const tutor = readRecord(features?.tutor);

  const modelId =
    readString(settings.modelId) ?? readString(settings.model) ?? readString(settings.model_id);
  const system = upgradeLegacyBaseSystem(readString(settings.system));

  const temperature = asNumber(generation?.temperature) ?? asNumber(settings.temperature);
  const topP =
    asNumber(generation?.topP) ??
    asNumber(generation?.top_p) ??
    asNumber(settings.topP) ??
    asNumber(settings.top_p);
  const maxTokens =
    asNumber(generation?.maxTokens) ??
    asNumber(generation?.max_tokens) ??
    asNumber(settings.maxTokens) ??
    asNumber(settings.max_tokens);
  const reasoningEffort =
    readReasoningEffort(generation?.reasoningEffort) ??
    readReasoningEffort(generation?.reasoning_effort) ??
    readReasoningEffort(settings.reasoningEffort) ??
    readReasoningEffort(settings.reasoning_effort) ??
    readReasoningEffort(generationReasoning?.effort);
  const reasoningTokens =
    asNumber(generation?.reasoningTokens) ??
    asNumber(generation?.reasoning_tokens) ??
    asNumber(settings.reasoningTokens) ??
    asNumber(settings.reasoning_tokens) ??
    asNumber(generationReasoning?.max_tokens);
  const providerSort =
    readString(generation?.providerSort) ??
    readString(generation?.provider_sort) ??
    readString(settings.providerSort) ??
    readString(settings.provider_sort);

  const nextGeneration =
    compactRecord({
      temperature,
      topP,
      maxTokens,
      reasoningEffort,
      reasoningTokens,
      providerSort,
    }) ?? {};

  const legacySearchWithBrave = readBoolean(settings.search_with_brave);
  const searchEnabled =
    readBoolean(search?.enabled) ??
    readBoolean(settings.searchEnabled) ??
    readBoolean(settings.search_enabled) ??
    (legacySearchWithBrave ? true : undefined) ??
    false;
  const searchProvider =
    readSearchProvider(search?.provider) ??
    readSearchProvider(settings.searchProvider) ??
    readSearchProvider(settings.search_provider) ??
    (legacySearchWithBrave ? 'tavily' : undefined) ??
    // Provider-native search needs no extra key, so it is the safe default for
    // a chat that never named one.
    NATIVE_SEARCH_MODE;

  const tutorEnabled =
    readBoolean(tutor?.enabled) ??
    readBoolean(settings.tutorEnabled) ??
    readBoolean(settings.tutor_mode) ??
    false;

  const nextTutor = compactRecord({
    enabled: tutorEnabled,
    defaultModelId:
      readString(tutor?.defaultModelId) ??
      readString(settings.tutorDefaultModelId) ??
      readString(settings.tutorDefaultModel) ??
      readString(settings.tutor_default_model),
    modelIdBeforeTutor: readString(tutor?.modelIdBeforeTutor),
    sample: readString(tutor?.sample),
    toolBudget:
      readRecord(tutor?.toolBudget) ??
      readRecord(settings.tutorToolBudget) ??
      readRecord(settings.tutor_tool_budget),
    learningPlan:
      readRecord(tutor?.learningPlan) ??
      readRecord(settings.learningPlan) ??
      readRecord(settings.tutorPlan) ??
      readRecord(settings.tutor_plan),
    planGenerated:
      readBoolean(tutor?.planGenerated) ??
      readBoolean(settings.planGenerated) ??
      readBoolean(settings.plan_generated),
    planGenerationModel:
      readString(tutor?.planGenerationModel) ??
      readString(settings.planGenerationModel) ??
      readString(settings.plan_generation_model),
    disablePlanGeneration:
      readBoolean(tutor?.disablePlanGeneration) ??
      readBoolean(settings.disablePlanGeneration) ??
      readBoolean(settings.disable_plan_generation),
    planEditable:
      readBoolean(tutor?.planEditable) ??
      readBoolean(settings.planEditable) ??
      readBoolean(settings.plan_editable),
    enableLearnerModel:
      readBoolean(tutor?.enableLearnerModel) ??
      readBoolean(settings.enableLearnerModel) ??
      readBoolean(settings.enable_learner_model),
    learnerModelVisible:
      readBoolean(tutor?.learnerModelVisible) ??
      readBoolean(settings.learnerModelVisible) ??
      readBoolean(settings.learner_model_visible),
    learnerModelEditable:
      readBoolean(tutor?.learnerModelEditable) ??
      readBoolean(settings.learnerModelEditable) ??
      readBoolean(settings.learner_model_editable),
    learnerModel:
      readRecord(tutor?.learnerModel) ??
      readRecord(settings.learnerModel) ??
      readRecord(settings.learner_model),
  }) ?? { enabled: tutorEnabled };

  const nextUi = {
    showThinkingByDefault:
      readBoolean(ui?.showThinkingByDefault) ??
      readBoolean(settings.showThinkingByDefault) ??
      readBoolean(settings.show_thinking_by_default) ??
      false,
    showStats:
      readBoolean(ui?.showStats) ??
      readBoolean(settings.showStats) ??
      readBoolean(settings.show_stats) ??
      false,
    showToolCallLog:
      readBoolean(ui?.showToolCallLog) ??
      readBoolean(settings.showToolCallLog) ??
      readBoolean(settings.show_tool_call_log) ??
      false,
    showDebugRawJson:
      readBoolean(ui?.showDebugRawJson) ??
      readBoolean(settings.showDebugRawJson) ??
      readBoolean(settings.show_debug_raw_json) ??
      true,
  };

  const next: UnknownRecord = {
    generation: nextGeneration,
    ui: nextUi,
    features: {
      search: { enabled: searchEnabled, provider: searchProvider },
      tutor: nextTutor,
    },
  };

  if (modelId !== undefined) next.modelId = modelId;
  if (system !== undefined) next.system = system;

  return next;
}
