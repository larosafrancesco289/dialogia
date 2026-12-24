// Module: modules/tutor/panels
// Responsibility: The tutor module's contribution to the shell's UI slots. This is
// the only place the module names where in the app it appears.
//
// Every entry is a `lazyComponent`, for two reasons: the components import the store,
// which imports `@/lib/modules`, so a static import here would be a cycle; and it
// keeps the tutor UI out of the first-load bundle.

import { lazyComponent } from '@/lib/ui/lazy';
import type { ModulePanels } from '@/lib/ui/panels';

export const tutorPanels: ModulePanels = {
  rightPanel: lazyComponent(() =>
    import('@/modules/tutor/components/learning-panel/LearningPanel').then((m) => m.LearningPanel),
  ),
  headerControls: lazyComponent(() =>
    import('@/modules/tutor/components/header/TutorHeaderSlot').then((m) => m.TutorHeaderSlot),
  ),
  phoneDrawer: lazyComponent(() =>
    import('@/modules/tutor/components/phone/TutorDrawerRow').then((m) => m.TutorDrawerRow),
  ),
  phoneHeaderLine: lazyComponent(() =>
    import('@/modules/tutor/components/phone/TutorHeaderLine').then((m) => m.TutorHeaderLine),
  ),
  welcomeModes: lazyComponent(() =>
    import('@/modules/tutor/components/welcome/WelcomeModes').then((m) => m.WelcomeModes),
  ),
  welcomeBelow: lazyComponent(() =>
    import('@/modules/tutor/components/welcome/WelcomeRefreshers').then((m) => m.WelcomeRefreshers),
  ),
  welcomeTry: lazyComponent(() =>
    import('@/modules/tutor/components/sample/SampleInvite').then((m) => m.SampleInvite),
  ),
  composerNotice: lazyComponent(() =>
    import('@/modules/tutor/components/TutorMovedNotice').then((m) => m.TutorMovedNotice),
  ),
  scriptedReplies: lazyComponent(() =>
    import('@/modules/tutor/components/sample/SampleReplies').then((m) => m.SampleReplies),
  ),
  settingsSection: lazyComponent(() =>
    import('@/modules/tutor/components/settings/TutorSettingsSection').then(
      (m) => m.TutorSettingsSection,
    ),
  ),
  messagePanel: lazyComponent(() =>
    import('@/modules/tutor/components/message/TutorMessagePanel').then((m) => m.TutorMessagePanel),
  ),
  messageFooter: lazyComponent(() =>
    import('@/modules/tutor/components/message/LearnerModelUpdates').then(
      (m) => m.LearnerModelUpdates,
    ),
  ),
  messageAfter: lazyComponent(() =>
    import('@/modules/tutor/components/message/LearnerModelUpdates').then((m) => m.TopicCompleted),
  ),
};
