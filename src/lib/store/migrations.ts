import type { PersistedStoreState } from '@/lib/store/types';
import { isRecord, readBoolean, readString } from '@/lib/utils/guards';

type PersistedState = Record<string, unknown>;

const stripDeprecatedUiFields = (ui: Record<string, unknown>): Record<string, unknown> => {
  const next = { ...ui };
  delete next['isStreaming'];
  delete next['nextModel'];
  delete next['nextSearchEnabled'];
  delete next['nextTutorMode'];
  delete next['overrides'];
  delete next['tutorMemoryModelId'];
  delete next['tutorMemoryFrequency'];
  delete next['tutorMemoryAutoUpdate'];
  delete next['tutorGlobalMemory'];
  delete next['tutorMemoryDebugByMessageId'];
  delete next['nextSearchWithBrave'];
  delete next['experimentalBrave'];
  return next;
};

const compactRecord = <T extends Record<string, unknown>>(input: T): T | undefined => {
  const entries = Object.entries(input).filter(([, value]) => value !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
};

const migrateUiToNested = (ui: Record<string, unknown>): Record<string, unknown> => {
  const base = stripDeprecatedUiFields(ui);
  const baseFlags = isRecord(base.flags) ? base.flags : undefined;
  const baseDebug = isRecord(base.debug) ? base.debug : undefined;
  const baseTutor = isRecord(base.tutor) ? base.tutor : undefined;
  const flags = compactRecord({
    experimentalTutor:
      readBoolean(baseFlags?.experimentalTutor) ?? readBoolean(base.experimentalTutor),
  });
  const debug = compactRecord({
    mode: readBoolean(baseDebug?.mode) ?? readBoolean(base.debugMode),
  });
  const tutor = compactRecord({
    contextMode: readString(baseTutor?.contextMode) ?? readString(base.tutorContextMode),
    defaultModelId: readString(baseTutor?.defaultModelId) ?? readString(base.tutorDefaultModelId),
    forceMode: readBoolean(baseTutor?.forceMode) ?? readBoolean(base.forceTutorMode),
  });

  return {
    ...(compactRecord({
      showSettings: base.showSettings,
      sidebarCollapsed: base.sidebarCollapsed,
      zdrOnly: base.zdrOnly,
    }) || {}),
    ...(flags ? { flags } : {}),
    ...(debug ? { debug } : {}),
    ...(tutor ? { tutor } : {}),
  };
};

export const migrateToV2 = (state: PersistedState): PersistedState => {
  const next: PersistedState = { ...state };

  if (isRecord(state.ui)) {
    next.ui = stripDeprecatedUiFields(state.ui);
  }

  return next;
};

export const migrateToV3 = (state: PersistedState): PersistedState => state;

export const migrateToV4 = (state: PersistedState): PersistedState => {
  const next: PersistedState = { ...state };
  if (isRecord(next.ui)) {
    next.ui = migrateUiToNested(next.ui);
  }
  return next;
};

// V5 and V6 are no-ops — the version bumps invalidate stale caches
// (chatDefaults was introduced as a persisted field at v6).

// V7 drops the research-study fields that left main with the dissertation apparatus.
export const migrateToV7 = (state: PersistedState): PersistedState => {
  if (!isRecord(state.ui) || !isRecord(state.ui.tutor)) return state;
  const tutor = { ...state.ui.tutor };
  delete tutor['researchMode'];
  delete tutor['studyCondition'];
  return { ...state, ui: { ...state.ui, tutor } };
};

// V8 drops the tutor's context mode: the tutor now reads its own state block,
// and no longer copies cards into the message history at either detail.
export const migrateToV8 = (state: PersistedState): PersistedState => {
  if (!isRecord(state.ui) || !isRecord(state.ui.tutor)) return state;
  const tutor = { ...state.ui.tutor };
  delete tutor['contextMode'];
  return { ...state, ui: { ...state.ui, tutor } };
};

// V9 moves the tutor from GPT-6 Luna to Claude Haiku 5.5. The UI defaults
// write the tutor model into every saved state, so the old default is rewritten
// (every tutor chat follows it); any other model the learner picked is kept.
export const migrateToV9 = (state: PersistedState): PersistedState => {
  if (!isRecord(state.ui) || !isRecord(state.ui.tutor)) return state;
  if (state.ui.tutor.defaultModelId !== 'openai/gpt-6-luna') return state;
  const tutor = { ...state.ui.tutor, defaultModelId: 'anthropic/claude-haiku-5.5' };
  return { ...state, ui: { ...state.ui, tutor } };
};

// V10 gives the tutor's default a name of its own, which means Claude Sonnet
// 5.6 on a Claude API key. Every saved state holds the old default, so it is
// rewritten; any other model stays, Claude Haiku picked from a Claude API key's
// own list included. The saved id cannot tell the old default from Haiku picked
// on OpenRouter, so `movedFrom` has Learn say so and offer the way back.
export const migrateToV10 = (state: PersistedState): PersistedState => {
  if (!isRecord(state.ui) || !isRecord(state.ui.tutor)) return state;
  if (state.ui.tutor.defaultModelId !== 'anthropic/claude-haiku-5.5') return state;
  const movedFrom = state.ui.tutor.defaultModelId;
  const tutor = { ...state.ui.tutor, defaultModelId: '~dialogia/tutor', movedFrom };
  return { ...state, ui: { ...state.ui, tutor } };
};

export const migrate = (persistedState: unknown, version = 0): PersistedStoreState => {
  if (!isRecord(persistedState)) return {} as PersistedStoreState;
  let state: PersistedState = persistedState;
  if (version < 2) state = migrateToV2(state);
  if (version < 3) state = migrateToV3(state);
  if (version < 4) state = migrateToV4(state);
  if (version < 7) state = migrateToV7(state);
  if (version < 8) state = migrateToV8(state);
  if (version < 9) state = migrateToV9(state);
  if (version < 10) state = migrateToV10(state);
  return state as PersistedStoreState;
};
