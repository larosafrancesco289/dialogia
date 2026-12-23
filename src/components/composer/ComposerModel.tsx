import { memo } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { ModelPicker } from '@/components/ModelPicker';
import { rememberSettingsTab } from '@/components/settings/sections/config';
import { useTutorModel } from '@/lib/hooks/useTutorModel';
import { useT } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';

// Component: ComposerModel
// Responsibility: Who the next message goes to, named beside the button that sends it, and
// changed there. On a phone the header's second line does this.

/** While the tutor teaches, its model is chosen in Settings, so its name opens Settings there. */
function TutorModelName() {
  const t = useT();
  const { label: model } = useTutorModel();
  const label = t('header.tutorModel', { model });
  return (
    <button
      type="button"
      className="model-picker-trigger composer-model"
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

/** Memoized: the composer draws again with every letter typed, and the picker need not. */
export const ComposerModel = memo(function ComposerModel({
  tutorEnabled,
}: {
  tutorEnabled: boolean;
}) {
  if (tutorEnabled) return <TutorModelName />;
  return (
    <ModelPicker
      renderTrigger={({ isOpen, label, tooltip, onClick }) => (
        <button
          type="button"
          className="model-picker-trigger composer-model"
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
});
