import type { ComponentType, SVGProps } from 'react';
import {
  BookmarkIcon,
  Cog6ToothIcon,
  DocumentPlusIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { shallow } from 'zustand/shallow';
import { ModuleSlot } from '@/components/ModuleSlot';
import { SidebarIcon } from '@/components/ui/icons';
import { useT } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';
import { selectCurrentChat, selectOnWelcomePage } from '@/lib/store/selectors';
import { displayChatTitle } from '@/lib/ui/chatTitle';
import { modKeyPrefix } from '@/lib/ui/globalShortcuts';
import { readyOnApproach } from '@/lib/ui/readyOnApproach';

export const HeaderDivider = () => <div className="header-divider" aria-hidden="true" />;

type HeaderButtonProps = {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  title?: string;
  onClick: () => void;
  /** Fetched when the pointer or focus reaches the button, so what it opens is ready. */
  prepare?: () => Promise<unknown>;
  'aria-expanded'?: boolean;
  'aria-haspopup'?: 'dialog';
  'aria-pressed'?: boolean;
  'data-action'?: string;
};

function HeaderButton({ icon: Icon, label, title = label, prepare, ...button }: HeaderButtonProps) {
  return (
    <button
      type="button"
      className="icon-button icon-button--lg hide-on-mobile"
      aria-label={label}
      title={title}
      {...(prepare && readyOnApproach(prepare))}
      {...button}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

/** Where you are: the chat's title, set like a running head. The welcome page has a headline. */
function ChatTitle() {
  const title = useChatStore((s) =>
    s.hydrated && !selectOnWelcomePage(s) ? selectCurrentChat(s)?.title : undefined,
  );
  if (!title) return null;
  return <h1 className="top-header__title truncate">{displayChatTitle(title)}</h1>;
}

export function TopHeader() {
  const t = useT();
  const { collapsed, settingsOpen, memoryOpen, searchOpen, setUI, newChat } = useChatStore(
    (s) => ({
      collapsed: s.ui.sidebarCollapsed ?? false,
      settingsOpen: s.ui.showSettings,
      memoryOpen: s.ui.memoryOpen ?? false,
      searchOpen: s.ui.quickSearchOpen ?? false,
      setUI: s.setUI,
      newChat: s.newChat,
    }),
    shallow,
  );
  return (
    <div className="app-header top-header">
      <div className="top-header__main">
        <button
          type="button"
          className="icon-button icon-button--lg"
          aria-label={t('header.toggleSidebar')}
          aria-expanded={!collapsed}
          title={t(collapsed ? 'header.expandSidebar' : 'header.collapseSidebar')}
          // The reader's own choice replaces any fold the window made.
          onClick={() => setUI({ sidebarCollapsed: !collapsed, sidebarFoldedByLayout: false })}
        >
          <SidebarIcon className="h-5 w-5" />
        </button>
        <HeaderDivider />
        <div className="top-header__center">
          <ChatTitle />
        </div>
        <HeaderDivider />
        <ModuleSlot slot="headerControls" />
        {/* The sidebar is the way around the app. Its buttons step into the bar only while it
            is hidden. */}
        {collapsed && (
          <div className="header-controls">
            <HeaderButton
              icon={DocumentPlusIcon}
              label={t('sidebar.newChat')}
              data-action="new-chat"
              onClick={() => void newChat()}
            />
            <HeaderButton
              icon={MagnifyingGlassIcon}
              label={t('header.openSearch')}
              title={t('header.openSearchShortcut', { mod: modKeyPrefix() })}
              aria-haspopup="dialog"
              aria-expanded={searchOpen}
              prepare={() => import('@/components/QuickSearchDialog')}
              onClick={() => setUI({ quickSearchOpen: !searchOpen })}
            />
            <HeaderButton
              icon={BookmarkIcon}
              label={t('header.openMemory')}
              title={t('nav.memory')}
              aria-pressed={memoryOpen}
              prepare={() => import('@/components/memory/MemoryPage')}
              onClick={() => setUI({ memoryOpen: !memoryOpen })}
            />
            <HeaderButton
              icon={Cog6ToothIcon}
              label={t('header.openSettings')}
              title={t('nav.settings')}
              aria-pressed={settingsOpen}
              prepare={() => import('@/components/settings/SettingsDrawer')}
              onClick={() => setUI({ showSettings: !settingsOpen })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
