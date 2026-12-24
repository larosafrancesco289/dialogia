import { SettingsSection } from '@/components/settings/SettingsSection';
import { ModelSearch } from '@/components/ModelSearch';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useChatStore } from '@/lib/store';
import {
  findModelById,
  formatModelLabel,
  isDynamicModelId,
  resolveDynamicModelId,
  resolveTutorModelId,
} from '@/lib/models';
import { getModelProviderLabel } from '@/lib/providers';
import type { StoreState } from '@/lib/store/types';
import type { RenderSection } from '@/components/settings/types';
import { DEFAULT_TUTOR_MODEL_ID } from '@/lib/constants';
import { TUTOR_HAIKU } from '@/data/curatedModels';
import { LessonCost } from '@/modules/tutor/components/LessonCost';
import { estimateLessonCost } from '@/modules/tutor/lib/lessonCost';
import { formatCost } from '@/components/message/MessageColophon';
import { useT } from '@/modules/tutor/i18n';

type TutorPanelProps = {
  renderSection: RenderSection;
  experimentalTutor: boolean;
  setUI: (ui: Partial<StoreState['ui']>) => void;
  ui: StoreState['ui'];
  onForceTutorModeChange: (enabled: boolean) => Promise<void>;
  tutorDefaultModel: string;
  setTutorDefaultModel: (value: string) => void;
};

export function TutorPanel(props: TutorPanelProps) {
  const t = useT();
  const {
    renderSection,
    experimentalTutor,
    setUI,
    ui,
    onForceTutorModeChange,
    tutorDefaultModel,
    setTutorDefaultModel,
  } = props;
  const models = useChatStore((s) => s.models);
  // Named as the header's model picker names it, with the provider beneath as
  // the favorites list has it; the raw id only for a model the list lacks.
  // The one a lesson runs on: a chosen model nobody serves any more gives way.
  const inUse =
    models.length > 0
      ? resolveTutorModelId(tutorDefaultModel, models)
      : resolveDynamicModelId(tutorDefaultModel, models);
  const modelMeta = findModelById(models, inUse);
  const modelName = formatModelLabel({ model: modelMeta, fallbackId: inUse });
  const newest =
    isDynamicModelId(tutorDefaultModel) && tutorDefaultModel !== DEFAULT_TUTOR_MODEL_ID;
  const modelDetail = newest
    ? t('settings.newest')
    : modelMeta
      ? getModelProviderLabel(modelMeta)
      : inUse;
  // One press to the tutor's default and to the inexpensive one, where served and not in use.
  const offers = [DEFAULT_TUTOR_MODEL_ID, TUTOR_HAIKU.id].flatMap((id) => {
    const model = findModelById(models, resolveTutorModelId(id, models));
    return model && model.id !== inUse
      ? [{ id: id === DEFAULT_TUTOR_MODEL_ID ? id : model.id, model }]
      : [];
  });
  const offered = offers.filter(
    (offer, i) => offers.findIndex((other) => other.model.id === offer.model.id) === i,
  );

  return (
    <>
      {renderSection(
        'tutor',
        'tutor',
        <SettingsSection title={t('settings.title')}>
          <ToggleSwitch
            checked={experimentalTutor}
            onChange={(checked) => setUI({ flags: { experimentalTutor: checked } })}
            label={t('settings.offer')}
            description={t('settings.offerHint')}
          />
          {experimentalTutor && (
            <>
              <ToggleSwitch
                checked={!!ui?.tutor?.forceMode}
                onChange={(checked) => {
                  void onForceTutorModeChange(checked);
                }}
                label={t('settings.always')}
                description={t('settings.alwaysHint')}
              />
              <ToggleSwitch
                checked={!!ui?.tutor?.autoScroll}
                onChange={(checked) => setUI({ tutor: { autoScroll: checked } })}
                label={t('settings.follow')}
                description={t('settings.followHint')}
              />
              <div className="field">
                <span className="field__label">{t('settings.model')}</span>
                <div>
                  <span className="settings-list__name">{modelName}</span>
                  <span className="settings-list__meta">{modelDetail}</span>
                  <LessonCost model={modelMeta} className="settings-list__meta" />
                </div>
                {offered.map(({ id, model }) => {
                  const name = formatModelLabel({ model });
                  const cost = estimateLessonCost(model);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="btn-outline btn-sm justify-self-start self-start"
                      onClick={() => setTutorDefaultModel(id)}
                    >
                      {cost == null
                        ? t('settings.useModel', { model: name })
                        : t('settings.useModelAt', { model: name, cost: formatCost(cost, 'USD') })}
                    </button>
                  );
                })}
                <ModelSearch
                  placeholder={t('settings.searchModel')}
                  ariaLabel={t('settings.searchModelLabel')}
                  selectedIds={[inUse]}
                  clearOnSelect
                  onSelect={(result) => setTutorDefaultModel(result.id)}
                />
                <p className="field__hint">{t('settings.modelHint')}</p>
              </div>
              <p className="field__hint">{t('settings.howItWorks')}</p>
            </>
          )}
        </SettingsSection>,
      )}
    </>
  );
}
