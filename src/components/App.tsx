import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { LazyMotion, MotionConfig } from 'framer-motion';
import { shallow } from 'zustand/shallow';
import { AppOverlays } from '@/components/AppOverlays';
import { ChatPane } from '@/components/chat/ChatPane';
import { MobileShell } from '@/components/mobile/MobileShell';
import { ModuleSlot } from '@/components/ModuleSlot';
import { ChatSidebar } from '@/components/sidebar/ChatSidebar';
import { TopHeader } from '@/components/TopHeader';
import { useAmbientMotionPause } from '@/lib/hooks/useAmbientMotionPause';
import { useAppBootstrap } from '@/lib/hooks/useAppBootstrap';
import { useGlobalShortcuts } from '@/lib/hooks/useGlobalShortcuts';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { selectRightPanelContent } from '@/lib/modules';
import { useChatStore } from '@/lib/store';
import { selectIsTutorEnabled } from '@/lib/store/selectors';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { cn } from '@/lib/ui/cn';
import { loadMotionFeatures } from '@/lib/ui/motion';

const motionFeatures = () => loadMotionFeatures().then(({ domMax }) => domMax);

/** How long after the page loads the side panels take their saved state without sliding. */
const LOAD_SETTLE_MS = 1000;

/**
 * The side panels arrive with the saved state (a plan loads a moment after the page):
 * what is open on load appears open, and only a change after that slides.
 */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), LOAD_SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return settled;
}

/** The chat whose plan last opened the Learning Hub by itself. */
type HubOpenedFor = MutableRefObject<string | undefined>;

/** The sidebar and the Learning Hub, and how they share a window's width. */
function useSidePanels(openedFor: HubOpenedFor) {
  const { collapsed, rightOpen, hasPlan, previewsPlan, chatId, tutorActive, setUI } = useChatStore(
    (s) => ({
      collapsed: s.ui.sidebarCollapsed ?? false,
      rightOpen: s.ui.plan?.rightPanelOpen ?? false,
      hasPlan: selectRightPanelContent(s),
      previewsPlan: !!s.ui.plan?.sheetPlanOverride,
      chatId: s.selectedChatId,
      tutorActive: selectIsTutorEnabled(s),
      setUI: s.setUI,
    }),
    shallow,
  );
  const crowded = useMediaQuery(MEDIA_QUERIES.sidePanels);

  // A chat's plan opens the panel once; shut by hand, it stays shut.
  useEffect(() => {
    if (!chatId) openedFor.current = undefined;
    else if (tutorActive && hasPlan && openedFor.current !== chatId) {
      openedFor.current = chatId;
      setUI({ plan: { rightPanelOpen: true } });
    }
  }, [chatId, tutorActive, hasPlan, openedFor, setUI]);

  // When the window is too narrow for both, the one opened last wins: opening the
  // sidebar closes the right panel, and anything else (the panel opening, the window
  // shrinking) collapses the sidebar.
  const hasRight = hasPlan || previewsPlan;
  const showRight = rightOpen && hasRight;
  const before = useRef({ collapsed, showRight });
  useEffect(() => {
    const { collapsed: wasCollapsed, showRight: wasRight } = before.current;
    before.current = { collapsed, showRight };
    if (!crowded || collapsed || !showRight) return;
    if (wasCollapsed && wasRight) setUI({ plan: { rightPanelOpen: false } });
    else setUI({ sidebarCollapsed: true });
  }, [collapsed, showRight, crowded, setUI]);

  return { collapsed, hasRight, showRight };
}

function DesktopShell({ hubOpenedFor }: { hubOpenedFor: HubOpenedFor }) {
  const settled = useSettled();
  const { collapsed, hasRight, showRight } = useSidePanels(hubOpenedFor);
  useGlobalShortcuts();
  return (
    <div className={cn('app-shell', !settled && 'is-settling')}>
      <div className={cn('sidebar-slot', collapsed && 'is-collapsed')} aria-hidden={collapsed}>
        <aside className="sidebar sidebar-panel">
          <ChatSidebar />
        </aside>
      </div>
      <main className="content">
        <TopHeader />
        <div className="flex-1 min-h-0">
          <ChatPane />
        </div>
        <AppOverlays />
      </main>
      <div
        className={cn('right-panel-slot', !showRight && 'is-collapsed')}
        aria-hidden={!showRight}
      >
        {/* Kept while it closes, so its content eases out with the slot. */}
        {hasRight && (
          <div className="right-panel-body">
            <ModuleSlot slot="rightPanel" />
          </div>
        )}
      </div>
    </div>
  );
}

export function App() {
  const { isMobile } = useAppBootstrap();
  useAmbientMotionPause();
  // Kept here, over both shells: a window narrowed to a phone's and back has not opened
  // the chat anew.
  const hubOpenedFor = useRef<string>();
  return (
    <LazyMotion features={motionFeatures} strict>
      <MotionConfig reducedMotion="user">
        {isMobile ? <MobileShell /> : <DesktopShell hubOpenedFor={hubOpenedFor} />}
      </MotionConfig>
    </LazyMotion>
  );
}
