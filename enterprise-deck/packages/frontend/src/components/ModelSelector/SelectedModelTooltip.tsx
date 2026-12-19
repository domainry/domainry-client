import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import type { AgentModel } from '@verdent/main/types';
import { Button, cn } from '@verdent/design/v2';
import type { AutoRoutingMode } from '@verdent/shared';
import { appController } from '@/models/AppController';
import {
  formatEffortLevelLabel,
  hasContextWindowCapability,
  hasEffortCapability,
  hasFastModeCapability,
  shouldShowThinkingToggle,
  type EffectiveModelCapabilitySelection,
} from '@/utils/modelCapabilityOptions';
import { formatMultiplier } from '@/utils/modelPresetUtils';
import { getTranslatedModelField } from '@/utils/modelTranslations';
import { ByokModelSummary } from './ByokModelSummary';
import { CliModelSummary } from './CliModelSummary';
import { detailCardClass, detailSummaryHeaderClass } from './CustomModelDetails';

interface TooltipSetting {
  detail?: string;
  label: string;
  value: string;
}

function TooltipSettings({ settings }: { settings: TooltipSetting[] }) {
  if (settings.length === 0) return null;

  return (
    <>
      <div className='h-0 border-t-[0.5px] border-black-clear-6-v2' />
      <dl className='grid grid-cols-[max-content_minmax(0,1fr)] gap-x-[12px] px-[6px] py-[3px] text-[12px] leading-[18px]'>
        {settings.map(setting => (
          <div className='contents' key={setting.label}>
            <dt className='flex flex-col text-black-clear-45-v2'>
              {setting.label}
              {setting.detail && (
                <span className='text-black-clear-35-v2'>{setting.detail}</span>
              )}
            </dt>
            <dd className='text-black-clear-45-v2'>{setting.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

interface SelectedModelTooltipProps {
  model: AgentModel;
  selection: EffectiveModelCapabilitySelection;
}

export function SelectedModelTooltip({
  model,
  selection,
}: SelectedModelTooltipProps) {
  useLingui();
  const isByok = model.isCustom === true;
  const isCli = model.source === 'cli' || Boolean(model.cliAgentDisplayName);
  const description = isByok || isCli
    ? ''
    : getTranslatedModelField(model.key, 'tagline', model.tagline) || model.description;
  const creditsDescription = isByok || isCli
    ? ''
    : getTranslatedModelField(model.key, 'creditsDescription', model.creditsDescription);
  const contextWindow =
    model.contextWindows?.find(option => option.tokens === selection.contextWindowTokens)
      ?.display ?? model.contextWindow;
  const effortLabel =
    typeof selection.effortLevel === 'number'
      ? model.effortLevels?.find(option => option.level === selection.effortLevel)?.label
      : undefined;
  const settings = [
    ...(shouldShowThinkingToggle(model)
      ? [
          {
            label: t`Thinking`,
            value: selection.thinkingEnabled === false ? t`Off` : t`On`,
          },
        ]
      : []),
    ...(hasFastModeCapability(model)
      ? [
          {
            label: t`Fast`,
            value: selection.fastModeEnabled === true ? t`On` : t`Off`,
          },
        ]
      : []),
    ...(hasContextWindowCapability(model) && contextWindow
      ? [{ label: t`Context window`, value: contextWindow }]
      : []),
    ...(hasEffortCapability(model) && effortLabel
      ? [{ label: t`Effort`, value: formatEffortLevelLabel(effortLabel) }]
      : []),
  ];
  const costDisplay = formatMultiplier(model.costMultiplier);

  return (
    <div className={detailCardClass}>
      <div className={detailSummaryHeaderClass}>
        {isByok ? (
          <ByokModelSummary model={model} />
        ) : isCli ? (
          <CliModelSummary model={model} />
        ) : (
          <>
            <h3 className='text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
              {model.label}
            </h3>
            {description && (
              <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>{description}</p>
            )}
            {(model.costMultiplier >= 0 || creditsDescription) && (
              <p className='text-[12px] leading-[18px] text-[#fe8b44]'>
                {model.costMultiplier >= 0 && (
                  <span className='block'>
                    {model.costMultiplier === 0 ? (
                      <Trans>No credit usage</Trans>
                    ) : (
                      t`${costDisplay} credit usage`
                    )}
                  </span>
                )}
                {creditsDescription && <span className='block'>{creditsDescription}</span>}
              </p>
            )}
          </>
        )}
      </div>

      <TooltipSettings settings={settings} />
    </div>
  );
}
