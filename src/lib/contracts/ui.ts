import type { LearningPlan, ReasoningEffort } from '@/lib/types';
import type { LanguagePreference } from '@/lib/i18n/locales';

export type UiFlagsSnapshot = {
  experimentalTutor?: boolean;
};

export type UiNextOverrides = {
  modelId?: string;
  /** `provider` is a SearchMode: NATIVE_SEARCH_MODE or a registered provider id. */
  search?: { enabled?: boolean; provider?: string };
  tutorMode?: boolean;
  reasoning?: { effort?: ReasoningEffort; tokens?: number };
  system?: string;
  maxTokens?: number;
  show?: {
    thinking?: boolean;
    stats?: boolean;
    toolCallLog?: boolean;
    debugRawJson?: boolean;
  };
};

export type UiDebugEntry = {
  body: string;
  createdAt: number;
};

export type UiDebugSnapshot = {
  mode?: boolean;
  byMessageId?: Record<string, UiDebugEntry>;
  autoReasoningModelIds?: Record<string, true>;
};

export type UiSearchEntry = {
  query: string;
  status: 'loading' | 'done' | 'error';
  results?: { title?: string; url?: string; description?: string }[];
  error?: string;
};

export type UiSearchSnapshot = {
  tavilyByMessageId?: Record<string, UiSearchEntry>;
};

export type UiTutorSnapshot = {
  defaultModelId?: string;
  /** The model lessons ran on before an update changed the default; gone once the learner has chosen. */
  movedFrom?: string;
  forceMode?: boolean;
  autoScroll?: boolean;
};

export type UiPlanSnapshot = {
  sheetOpen?: boolean;
  sheetPlanOverride?: LearningPlan | null;
  rightPanelOpen?: boolean;
  rightPanelTab?: 'plan' | 'progress';
  /** The Learning Hub shows its editing controls (Revise) instead of the contents. */
  revising?: boolean;
};

export type UiMobileSnapshot = {
  /** The chat list, drawn in from the left edge. */
  drawerOpen: boolean;
  composerFocused: boolean;
};

export type NoticeTone = 'info' | 'success' | 'error';

export type UiSnapshot = {
  showSettings: boolean;
  /**
   * The provider setup sheet is open; session-scoped, never persisted. It
   * opens only when asked for (Connect a model, a send with no key).
   */
  setupOpen?: boolean;
  /** Why the sheet opened, when a send needed a key it lacks; session-scoped. */
  setupReason?: string;
  /** The Memory page is open; session-scoped, never persisted. */
  memoryOpen?: boolean;
  /** The folder the Memory page opens on, when something asked for one. */
  memoryFolderId?: string;
  /** Quick search dialog (Cmd/Ctrl+K) is open; session-scoped, never persisted. */
  quickSearchOpen?: boolean;
  /** What quick search opens on, when it was asked from the sidebar's own search. */
  quickSearchQuery?: string;
  /**
   * Message a search result asked to reveal in its chat, and the words it was found by;
   * session-scoped, never persisted.
   */
  jumpToMessage?: { chatId: string; messageId: string; words: string; nonce: number };
  /**
   * The sidebar is folded because the window is phone-width, not because the
   * reader folded it; session-scoped, and the fold is not saved as their choice.
   */
  sidebarFoldedByLayout?: boolean;
  activeTurnByChatId: Record<string, number>;
  /**
   * When a reply's request goes out again after the provider was busy (epoch
   * ms), by message id, while it waits; session-scoped, never persisted.
   */
  retryAtByMessageId?: Record<string, number>;
  notice?: string;
  /** How the notice reads: a passing fact, a confirmation, or something wrong. */
  noticeTone?: NoticeTone;
  overrides?: UiNextOverrides;
  zdrOnly?: boolean;
  messageTimestamps?: boolean;
  /** The app's language: "auto" follows the browser's languages; absent means auto. */
  language?: LanguagePreference;
  /** Long-term memory is read and written in chats; absent means on. */
  memoryEnabled?: boolean;
  /** The model may save sensitive details (health, beliefs) unasked; absent means on. */
  memorySensitive?: boolean;
  /** Last concrete model each dynamic default alias resolved to. */
  dynamicDefaultResolutions?: Record<string, string>;
  flags: UiFlagsSnapshot;
  debug: UiDebugSnapshot;
  search: UiSearchSnapshot;
  tutor?: UiTutorSnapshot;
  plan?: UiPlanSnapshot;
  mobile: UiMobileSnapshot;
};
