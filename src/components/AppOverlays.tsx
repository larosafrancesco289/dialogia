import { shallow } from 'zustand/shallow';
import { useChatStore } from '@/lib/store';
import { selectSetupSheetOpen } from '@/lib/store/selectors';
import { lazyComponent } from '@/lib/ui/lazy';

const SettingsDrawer = lazyComponent(() =>
  import('@/components/settings/SettingsDrawer').then((mod) => mod.SettingsDrawer),
);
const MemoryPage = lazyComponent(() =>
  import('@/components/memory/MemoryPage').then((mod) => mod.MemoryPage),
);
const QuickSearchDialog = lazyComponent(() =>
  import('@/components/QuickSearchDialog').then((mod) => mod.QuickSearchDialog),
);
const SetupSheet = lazyComponent(() =>
  import('@/components/SetupSheet').then((mod) => mod.SetupSheet),
);
const GlobalNotice = lazyComponent(() =>
  import('@/components/GlobalNotice').then((mod) => mod.GlobalNotice),
);

/** What opens over the app, on a desktop and a phone alike; each loads when first asked for. */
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
