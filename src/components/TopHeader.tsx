import type { ComponentType, SVGProps } from 'react';
import {
  BookmarkIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  DocumentPlusIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { shallow } from 'zustand/shallow';
import { ModelPicker } from '@/components/ModelPicker';
import { ModuleSlot } from '@/components/ModuleSlot';
import { rememberSettingsTab } from '@/components/settings/sections/config';
import { SidebarIcon } from '@/components/ui/icons';
import { useTutorModel } from '@/lib/hooks/useTutorModel';
import { useT } from '@/lib/i18n';
import { playsFromScript } from '@/lib/modules';
import { useChatStore } from '@/lib/store';
import { selectCurrentChat, selectIsTutorEnabled } from '@/lib/store/selectors';
import { displayChatTitle } from '@/lib/ui/chatTitle';
import { modKeyPrefix } from '@/lib/ui/globalShortcuts';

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
  const getReady = prepare && (() => void prepare().catch(() => undefined));
  return (
    <button
      type="button"
      className="icon-button icon-button--lg hide-on-mobile"
      aria-label={label}
      title={title}
      onMouseEnter={getReady}
      onFocus={getReady}
      {...button}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

/** While the tutor teaches, its model is chosen in Settings, so its name opens Settings there. */
function TutorModelName() {
  const t = useT();
  const { label: model } = useTutorModel();
  const label = t('header.tutorModel', { model });
  return (
    <button
      type="button"
      className="model-picker-trigger"
      aria-label={label}
      title={label}
      onClick={() => {
        rememberSettingsTab('tutor');
        useChatStore.getState().setUI({ showSettings: true });
      }}
    >
      <span className="model-picker-trigger__name truncate">{model}</span>
    </button>
  );
}

/**
 * The model's name at the head of the page, like a running head. Capabilities
 * live in the picker, not here: the bar only says who you are talking to.
 */
const ModelName = () => (
  <ModelPicker
    renderTrigger={({ isOpen, label, tooltip, onClick }) => (
      <button
        type="button"
        className="model-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={onClick}
        title={tooltip || undefined}
      >
        <span className="model-picker-trigger__name truncate">{label}</span>
        <ChevronDownIcon className="model-picker-trigger__chevron h-4 w-4 shrink-0" />
      </button>
    )}
  />
);

/** A chat a module plays from a script has no model to name: its title stands there. */
function ScriptTitle() {
  const title = useChatStore((s) => selectCurrentChat(s)?.title);
  return (
    <p className="top-header__title model-picker-trigger__name truncate">
      {displayChatTitle(title)}
    </p>
  );
}

export function TopHeader() {
  const t = useT();
  const { collapsed, settingsOpen, memoryOpen, searchOpen, tutorActive, scripted, setUI, newChat } =
    useChatStore(
      (s) => ({
        collapsed: s.ui.sidebarCollapsed ?? false,
        settingsOpen: s.ui.showSettings,
        memoryOpen: s.ui.memoryOpen ?? false,
        searchOpen: s.ui.quickSearchOpen ?? false,
        tutorActive: selectIsTutorEnabled(s),
        scripted: playsFromScript(s, s.selectedChatId),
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
          {scripted ? <ScriptTitle /> : tutorActive ? <TutorModelName /> : <ModelName />}
        </div>
        <HeaderDivider />
        <ModuleSlot slot="headerControls" />
        <div className="header-controls">
          {/* The sidebar owns chat navigation; its new-chat button steps into
              the bar only while the sidebar is hidden. */}
          {collapsed && (
            <HeaderButton
              icon={DocumentPlusIcon}
              label={t('sidebar.newChat')}
              data-action="new-chat"
              onClick={() => void newChat()}
            />
          )}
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
      </div>
    </div>
  );
}
