import { shallow } from 'zustand/shallow';
import { GlobalNotice } from '@/components/GlobalNotice';
import type { UIStatePartial } from '@/lib/store/uiTypes';
import { t } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';
import { selectSetupSheetOpen } from '@/lib/store/selectors';
import { lazyComponent } from '@/lib/ui/lazy';

/** What did not load says so and counts as closed, so asking again tries again. */
const missing = (closed: UIStatePartial) => ({
  onMissing: () => {
    const { setUI, setNotice } = useChatStore.getState();
    setUI(closed);
    setNotice(t('notice.partMissing'));
  },
});

const SettingsDrawer = lazyComponent(
  () => import('@/components/settings/SettingsDrawer').then((mod) => mod.SettingsDrawer),
  missing({ showSettings: false }),
);
const MemoryPage = lazyComponent(
  () => import('@/components/memory/MemoryPage').then((mod) => mod.MemoryPage),
  missing({ memoryOpen: false, memoryFolderId: undefined }),
);
const QuickSearchDialog = lazyComponent(
  () => import('@/components/QuickSearchDialog').then((mod) => mod.QuickSearchDialog),
  missing({ quickSearchOpen: false }),
);
const SetupSheet = lazyComponent(
  () => import('@/components/SetupSheet').then((mod) => mod.SetupSheet),
  missing({ setupOpen: false }),
);

/**
 * What opens over the app, on a desktop and a phone alike. Each loads when first asked for,
 * but for the notice, which comes with the app: it is what says that something did not load.
 */
export function AppOverlays({ onPhone = false }: { onPhone?: boolean }) {
  const open = useChatStore(
    ({ ui, ...state }) => ({
      settings: ui.showSettings,
      memory: !!ui.memoryOpen,
      search: !!ui.quickSearchOpen,
      setup: selectSetupSheetOpen({ ui, ...state }),
      notice: !!ui.notice,
    }),
    shallow,
  );
  return (
    <>
      {open.settings && <SettingsDrawer />}
      {open.memory && <MemoryPage />}
      {open.search && <QuickSearchDialog />}
      {open.setup && <SetupSheet />}
      {open.notice && <GlobalNotice portal={onPhone} />}
    </>
  );
}
