import { HeaderDivider } from '@/components/TopHeader';
import { usePlanCallbacks } from '@/modules/tutor/ui/usePlanCallbacks';
import { useTutorToggle } from '@/modules/tutor/ui/useTutorToggle';
import { PlanStatusBadge } from '@/modules/tutor/components/header/PlanStatusBadge';
import { TutorToggle } from '@/modules/tutor/components/header/TutorToggle';

/**
 * The tutor module's `headerControls` slot: the mode toggle and the plan badge.
 * Reads everything it needs from the store, so the shell mounts it
 * without passing props and knows nothing about learning plans.
 */
export function TutorHeaderSlot() {
  const tutor = useTutorToggle();

  const { learningPlan, hasPlan, planProgress, shown, rightPanelOpen, onToggleRightPanel } =
    usePlanCallbacks();

  return (
    <>
      {tutor.inChrome && (
        <>
          <TutorToggle
            active={tutor.active}
            forceTutorMode={tutor.forced}
            onToggle={tutor.toggle}
          />
          <HeaderDivider />
        </>
      )}

      {tutor.active && hasPlan && (
        <>
          <PlanStatusBadge
            hasPlan={hasPlan}
            planProgress={planProgress}
            shown={shown}
            learningPlan={learningPlan}
            panelOpen={rightPanelOpen}
            onToggleRightPanel={onToggleRightPanel}
          />
          <HeaderDivider />
        </>
      )}
    </>
  );
}
