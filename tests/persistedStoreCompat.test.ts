import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adoptPersistedState,
  buildPersistedState,
  createPersistedStateReader,
  mergePersistedState,
  readPersistedSnapshot,
} from '@/lib/store/persistence';
import { migrate } from '@/lib/store/migrations';
import type { PersistedStoreState, StoreState } from '@/lib/store/types';
import { createTestStore } from './helpers/createTestStoreState';

const freshState = (): StoreState => {
  return createTestStore().getState();
};

/** A localStorage blob written by the pre-refactor build (persist version 6). */
const preRefactorBlob = {
  selectedChatId: 'chat-42',
  favoriteModelIds: ['anthropic/claude-3.5-sonnet'],
  hiddenModelIds: ['openai/gpt-3.5-turbo'],
  zdrModelIds: ['a/b'],
  zdrProviderIds: ['anthropic'],
  zdrFetchedAt: 1_700_000_000_000,
  ui: {
    showSettings: false,
    sidebarCollapsed: true,
    zdrOnly: true,
    messageTimestamps: true,
    // Written by the first-run tour and the setup sheet that opened by itself.
    introSeen: true,
    setupDismissed: true,
    dynamicDefaultResolutions: { 'dialogia/latest': 'anthropic/claude-3.5-sonnet' },
    chatDefaults: { modelId: 'anthropic/claude-3.5-sonnet' },
    flags: { experimentalTutor: true },
    debug: { mode: true },
    tutor: {
      contextMode: 'full',
      defaultModelId: 'anthropic/claude-3.5-haiku',
      forceMode: true,
      autoScroll: true,
      researchMode: 'plan_plus_model',
      studyCondition: 'B',
    },
    plan: { rightPanelOpen: true },
  },
};

test('a pre-refactor persisted blob survives migrate + merge', () => {
  const migrated = migrate(preRefactorBlob, 6) as PersistedStoreState;
  const merged = mergePersistedState(freshState(), migrated);

  assert.equal(merged.selectedChatId, 'chat-42');
  assert.deepEqual(merged.favoriteModelIds, ['anthropic/claude-3.5-sonnet']);
  assert.deepEqual(merged.hiddenModelIds, ['openai/gpt-3.5-turbo']);
  assert.deepEqual(merged.zdrModelIds, ['a/b']);
  assert.equal(merged.zdrFetchedAt, 1_700_000_000_000);

  assert.equal(merged.ui.sidebarCollapsed, true);
  assert.equal(merged.ui.zdrOnly, true);
  assert.equal(merged.ui.messageTimestamps, true);
  assert.equal(merged.ui.chatDefaults?.modelId, 'anthropic/claude-3.5-sonnet');
  assert.equal(merged.ui.flags.experimentalTutor, true);
  assert.equal(merged.ui.debug.mode, true);
  assert.equal(merged.ui.tutor?.forceMode, true);
  assert.equal(merged.ui.tutor?.defaultModelId, 'anthropic/claude-3.5-haiku');
  assert.equal(merged.ui.plan?.rightPanelOpen, true);

  // Ephemeral UI state must still be present after merging a partial blob.
  assert.ok(merged.ui.mobile);
  assert.ok(merged.ui.search);
});

test('a saved tutor model that was an old default becomes the default, and nothing else moves', () => {
  // Every v8 state holds the tutor model, because the UI defaults write it.
  const saved = (defaultModelId: string) => ({
    ...preRefactorBlob,
    ui: { ...preRefactorBlob.ui, tutor: { defaultModelId, forceMode: true, autoScroll: true } },
  });
  const luna = mergePersistedState(freshState(), migrate(saved('openai/gpt-6-luna'), 8) as never);
  assert.equal(luna.ui.tutor?.defaultModelId, '~dialogia/tutor');
  assert.equal(luna.ui.tutor?.forceMode, true);
  // Learn says what changed and offers the way back.
  assert.equal(luna.ui.tutor?.movedFrom, 'anthropic/claude-haiku-5.5');
  assert.equal(luna.selectedChatId, 'chat-42');

  assert.equal(
    migrate(saved('anthropic/claude-haiku-5.5'), 9).ui?.tutor?.defaultModelId,
    '~dialogia/tutor',
  );

  // A model the learner chose stays, and so do Luna's newest under its family id and Haiku
  // picked from a Claude API key's list, which was never the default's name.
  for (const chosen of [
    'openai/gpt-6-sol',
    '~openai/gpt-luna-latest',
    'openai/gpt-6-luna-pro',
    'anthropic-direct/claude-haiku-5-5',
  ]) {
    const kept = mergePersistedState(freshState(), migrate(saved(chosen), 8) as never);
    assert.equal(kept.ui.tutor?.defaultModelId, chosen);
    assert.equal(kept.ui.tutor?.movedFrom, undefined);
  }
  // Haiku chosen since then is a choice, and a state already past v9 is left alone.
  for (const [chosen, version] of [
    ['openai/gpt-6-luna', 9],
    ['anthropic/claude-haiku-5.5', 10],
  ] as const) {
    assert.equal(migrate(saved(chosen), version).ui?.tutor?.defaultModelId, chosen);
  }
});

test('partialize emits the same key set the pre-refactor build wrote', () => {
  const merged = mergePersistedState(freshState(), migrate(preRefactorBlob, 6) as never);
  const persisted = buildPersistedState(merged as StoreState);

  // `customEndpoints` is additive: Stage 3 added a key, renamed none. So is
  // `anthropicWorkspaceId`, the Claude connection's workspace.
  assert.deepEqual(Object.keys(persisted).sort(), [
    'anthropicWorkspaceId',
    'customEndpoints',
    'favoriteModelIds',
    'hiddenModelIds',
    'selectedChatId',
    'ui',
    'zdrFetchedAt',
    'zdrModelIds',
    'zdrProviderIds',
  ]);
  // `language` is additive too: the app's language, "auto" until chosen.
  assert.equal(persisted.ui.language, 'auto');
  // `introSeen` and `setupDismissed` went with the first-run tour and the setup
  // sheet opening by itself; a stored value is never read, and never written again.
  assert.equal('introSeen' in persisted.ui, false);
  assert.equal('setupDismissed' in persisted.ui, false);
  assert.deepEqual(Object.keys(persisted.ui).sort(), [
    'chatDefaults',
    'debug',
    'dynamicDefaultResolutions',
    'flags',
    'language',
    'memoryEnabled',
    'memorySensitive',
    'messageTimestamps',
    'plan',
    'showSettings',
    'sidebarCollapsed',
    'tutor',
    'zdrOnly',
  ]);
  // v8 dropped `contextMode` on purpose (the tutor no longer copies cards into
  // history); the tutor keys that remain are the user's preferences.
  assert.deepEqual(Object.keys(persisted.ui.tutor ?? {}).sort(), [
    'autoScroll',
    'defaultModelId',
    'forceMode',
    'movedFrom',
  ]);
});

test('a persist round-trip is stable', () => {
  const first = buildPersistedState(
    mergePersistedState(freshState(), migrate(preRefactorBlob, 6) as never) as StoreState,
  );
  const second = buildPersistedState(
    mergePersistedState(freshState(), first as PersistedStoreState) as StoreState,
  );
  assert.deepEqual(second, first);
});

test('an open Settings drawer is not restored on load', () => {
  const merged = mergePersistedState(
    freshState(),
    migrate(
      { ...preRefactorBlob, ui: { ...preRefactorBlob.ui, showSettings: true } },
      6,
    ) as PersistedStoreState,
  );
  assert.equal(merged.ui.showSettings, false);
});

test('a sidebar folded by a phone-width window is saved open; one the reader folded stays folded', () => {
  const byLayout = buildPersistedState({
    ...freshState(),
    ui: { ...freshState().ui, sidebarCollapsed: true, sidebarFoldedByLayout: true },
  });
  assert.equal(byLayout.ui.sidebarCollapsed, false);
  assert.equal('sidebarFoldedByLayout' in byLayout.ui, false);

  const byReader = buildPersistedState({
    ...freshState(),
    ui: { ...freshState().ui, sidebarCollapsed: true },
  });
  assert.equal(byReader.ui.sidebarCollapsed, true);
});

test("another tab's preferences are adopted, this window's view is kept", () => {
  const current = freshState();
  current.selectedChatId = 'mine';
  current.ui = { ...current.ui, showSettings: true, sidebarCollapsed: false };
  const other = buildPersistedState({
    ...freshState(),
    selectedChatId: 'theirs',
    favoriteModelIds: ['openai/gpt-6-luna'],
    ui: { ...freshState().ui, showSettings: false, sidebarCollapsed: true, zdrOnly: true },
  });

  const adopted = adoptPersistedState(current, other);

  assert.deepEqual(adopted.favoriteModelIds, ['openai/gpt-6-luna']);
  assert.equal(adopted.ui.zdrOnly, true);
  assert.equal(adopted.selectedChatId, 'mine');
  assert.equal(adopted.ui.showSettings, true);
  assert.equal(adopted.ui.sidebarCollapsed, false);
});

test('a snapshot from another tab is read, migrated, or refused', () => {
  const state = buildPersistedState(freshState());
  const identity = (s: unknown) => s;
  const raw = (version: number) => JSON.stringify({ state, version });

  assert.deepEqual(readPersistedSnapshot(raw(8), 8, identity), JSON.parse(JSON.stringify(state)));
  assert.equal(readPersistedSnapshot(raw(9), 8, identity), undefined);
  assert.equal(readPersistedSnapshot('not json', 8, identity), undefined);
  assert.equal(readPersistedSnapshot(JSON.stringify({ version: 8 }), 8, identity), undefined);
  let migratedFrom: number | undefined;
  readPersistedSnapshot(raw(6), 8, (s, from) => {
    migratedFrom = from;
    return s;
  });
  assert.equal(migratedFrom, 6);
});

test('the saved blob is rebuilt only when a persisted key changes', () => {
  const read = createPersistedStateReader();
  const state = freshState();
  const first = read(state);
  // A reply arriving changes messages, thirty times a second, and no preference.
  assert.equal(read({ ...state, messagesByChatId: { c1: [] } }), first);
  const changed = read({ ...state, favoriteModelIds: ['a/b'] });
  assert.notEqual(changed, first);
  assert.deepEqual(changed.favoriteModelIds, ['a/b']);
});
