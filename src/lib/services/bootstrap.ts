// Module: services/bootstrap
// Responsibility: Hydrate store from persisted repository data and schedule background refreshes.

import { repository } from '@/lib/db';
import { loadKeys } from '@/lib/keys/store';
import type { StoreGetter, StoreSetter } from '@/lib/store/types';
import { ENABLED_MODULES } from '@/lib/modules';
import { whenIdle } from '@/lib/ui/lazy';
import { compareByRecency } from '@/lib/ui/sidebar/folderTree';
import { refreshZdrListsIfNeeded } from '@/lib/policy/zdr/cache';
import { hasKey } from '@/lib/keys/store';
import { OPENROUTER_KEY_REF } from '@/lib/transport/endpoints';
import { ZDR_CACHE_TTL_MS } from '@/lib/policy/zdr/constants';

let zdrRefreshInterval: ReturnType<typeof setInterval> | null = null;

function scheduleZdrRefresh(set: StoreSetter, get: StoreGetter) {
  if (typeof window === 'undefined' || zdrRefreshInterval) return;
  zdrRefreshInterval = setInterval(() => {
    if (!hasKey(OPENROUTER_KEY_REF)) return;
    refreshZdrListsIfNeeded(set, get).catch(() => undefined);
  }, ZDR_CACHE_TTL_MS);
}

/** Reading ahead waits for the page to be idle, but not for ever. */
const IDLE_TIMEOUT_MS = 5000;

/** How many chats the person is likely to open next are read ahead. */
const PREFETCHED_CHATS = 12;

/**
 * Reads the latest chats' messages while the browser is idle, so opening one is
 * instant. Only the latest: an older one opens from disk in a few milliseconds,
 * and a long history with its pictures does not belong in memory all day.
 */
function prefetchLatestChats(get: StoreGetter) {
  if (typeof window === 'undefined') return;
  const queue = [...get().chats]
    .sort(compareByRecency)
    .map((chat) => chat.id)
    .filter((chatId) => !get().loadedMessageChatIds[chatId])
    .slice(0, PREFETCHED_CHATS);
  const readNext = () => {
    const next = queue.shift();
    if (!next) return;
    void get()
      .ensureChatMessagesLoaded(next)
      .catch(() => undefined)
      .then(() => whenIdle(readNext, IDLE_TIMEOUT_MS));
  };
  whenIdle(readNext, IDLE_TIMEOUT_MS);
}

let inflightBootstrap: Promise<void> | null = null;

/**
 * Concurrent callers (e.g. desktop and mobile shells mounting together) share one
 * run so startup fetches are not duplicated. A later call still re-hydrates, which
 * the import flow relies on.
 */
export function bootstrapApp(set: StoreSetter, get: StoreGetter): Promise<void> {
  if (inflightBootstrap) return inflightBootstrap;
  inflightBootstrap = runBootstrap(set, get).finally(() => {
    inflightBootstrap = null;
  });
  return inflightBootstrap;
}

async function runBootstrap(set: StoreSetter, get: StoreGetter): Promise<void> {
  // Keys gate every provider call, so they are warmed before anything can
  // conclude that nothing is configured.
  await loadKeys();
  const { chats, folders, messages, chatIdsWithMessages, selectedChatId } =
    await repository.loadRepositorySnapshot(get().selectedChatId);

  const marked = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true as const]));
  const nonEmptyChatIds = marked(chatIdsWithMessages);
  // A chat with nothing saved has nothing to load.
  const emptyChatIds = chats.map((chat) => chat.id).filter((id) => !nonEmptyChatIds[id]);

  set(() => ({
    chats,
    folders,
    messagesByChatId: messages,
    selectedChatId,
    loadedMessageChatIds: marked([...Object.keys(messages), ...emptyChatIds]),
    nonEmptyChatIds,
    hydrated: true,
  }));

  try {
    await get().loadMemory();
  } catch {
    /* memory failing to load must never block startup */
  }

  for (const appModule of ENABLED_MODULES) {
    try {
      await appModule.onBootstrap?.({ get, set });
    } catch {
      /* a module failing to warm must never block startup */
    }
  }

  prefetchLatestChats(get);

  // OpenRouter's zero-data-retention lists (half a megabyte) describe its
  // providers alone: someone without an OpenRouter key, on a local server
  // say, never sends it a request. Loading OpenRouter's models fetches them.
  if (hasKey(OPENROUTER_KEY_REF)) {
    try {
      await refreshZdrListsIfNeeded(set, get);
    } catch {
      /* ignore ZDR refresh failures */
    }
  }

  scheduleZdrRefresh(set, get);
}
