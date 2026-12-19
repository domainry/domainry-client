import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design/v2';
import type { AgentModel } from '@verdent/main/types';
import { useMemo, useSyncExternalStore } from 'react';
import {
  isModelCapabilityEditable,
  resolveModelCapabilitySelection,
} from '@/utils/modelCapabilityOptions';
import {
  loadModelCapabilitySelection,
  saveModelCapabilitySelection,
  subscribeModelCapabilitySelection,
  type StoredModelCapabilitySelection,
} from '@/utils/modelCapabilitySelectionStorage';
import { formatMultiplier } from '@/utils/modelPresetUtils';
import { getTranslatedModelField } from '@/utils/modelTranslations';
import { getThinkModeFieldsFromSelection } from '@/utils/thinkModeTelemetry';
import { ByokModelSummary } from './ByokModelSummary';
import { CliModelSummary } from './CliModelSummary';
import { ModelCapabilityMenu } from './ModelCapabilityMenu';

export const detailCardClass =
  'flex w-[250px] flex-col gap-[10px] rounded-[12px] bg-background-deck-overlay-modal-v2 px-[10px] pb-[10px] pt-[6px] text-left shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] ring-[0.5px] ring-inset ring-black-clear-10-v2 backdrop-blur-[30px]';
export const detailSummaryHeaderClass = 'flex flex-col gap-[4px] px-[6px] py-[3px]';

interface CustomModelDetailsProps {
  model: AgentModel;
  dashedDividers?: boolean;
  displayMode?: 'combined' | 'preview' | 'editor';
  legacyEffortLevel?: number;
  onLegacyEffortChange?: (level: number) => void;
  onSettingsChange?: () => void;
  onEffortLevelChange?: (effortLevel: string) => void;
}

export function CustomModelDetails({
  model,
  dashedDividers = false,
  displayMode = 'combined',
  legacyEffortLevel,
  onLegacyEffortChange,
  onSettingsChange,
  onEffortLevelChange,
}: CustomModelDetailsProps) {
  useLingui();
  const selectionSnapshot = useSyncExternalStore(
    subscribeModelCapabilitySelection,
    () => JSON.stringify(loadModelCapabilitySelection(model.key)),
    () => JSON.stringify(loadModelCapabilitySelection(model.key)),
  );
  const storedSelection = useMemo(
    () => JSON.parse(selectionSnapshot) as StoredModelCapabilitySelection,
    [selectionSnapshot],
  );
  // BYOK and CLI cards use their source metadata instead of platform credit copy.
  const isByok = model.isCustom === true;
  const isCli = model.source === 'cli' || Boolean(model.cliAgentDisplayName);
  const tagline =
    isByok || isCli
      ? ''
      : getTranslatedModelField(model.key, 'tagline', model.tagline) || model.description;
  const creditsDescription =
    isByok || isCli
      ? ''
      : getTranslatedModelField(model.key, 'creditsDescription', model.creditsDescription);
  const costDisplay = formatMultiplier(model.costMultiplier);
  const legacyEffortLevels =
    !isModelCapabilityEditable(model) &&
    model.supportsReasoningEffort === true &&
    model.reasoningLevels?.length
      ? model.reasoningLevels
      : undefined;
  // Surface only what the model actually supports: graded levels become effort
  // options, a level-0 entry means thinking can be toggled off.
  const legacyGradedLevels = legacyEffortLevels?.filter((level) => level.level > 0);
  const legacySupportsAdaptiveThinking =
    legacyEffortLevels?.some((level) => level.level === 0) === true;
  const capabilityModel = legacyEffortLevels
    ? {
        ...model,
        effortLevels: legacyGradedLevels?.map(({ level, label }) => ({ level, label })),
        supportsAdaptiveThinking: legacySupportsAdaptiveThinking,
        defaultEffortLevel:
          typeof model.defaultReasoningLevel === 'number' && model.defaultReasoningLevel > 0
            ? model.defaultReasoningLevel
            : undefined,
      }
    : model;
  const effectiveStoredSelection = legacyEffortLevels
    ? {
        ...storedSelection,
        ...(typeof legacyEffortLevel === 'number'
          ? { effortLevel: legacyEffortLevel, thinkingEnabled: legacyEffortLevel > 0 }
          : {}),
      }
    : storedSelection;
  const hasSettings = isModelCapabilityEditable(capabilityModel);
  const resolvedSelection = resolveModelCapabilitySelection(
    capabilityModel,
    effectiveStoredSelection,
  );
  const handleSelectionChange = (selection: StoredModelCapabilitySelection) => {
    const previousEffort = getThinkModeFieldsFromSelection(
      capabilityModel,
      effectiveStoredSelection,
    ).effort_level;
    const nextEffort = getThinkModeFieldsFromSelection(capabilityModel, selection).effort_level;
    if (nextEffort !== previousEffort) onEffortLevelChange?.(nextEffort);
    saveModelCapabilitySelection(model.key, selection);
    onSettingsChange?.();
    if (legacyEffortLevels) {
      if (selection.thinkingEnabled === false) {
        onLegacyEffortChange?.(0);
        return;
      }
      const resolved = resolveModelCapabilitySelection(capabilityModel, selection);
      if (typeof resolved.effortLevel === 'number') {
        onLegacyEffortChange?.(resolved.effortLevel);
      }
    }
  };

  if (displayMode === 'editor') {
    return (
      <div className={detailCardClass}>
        <ModelCapabilityMenu
          model={capabilityModel}
          storedSelection={{
            ...effectiveStoredSelection,
            thinkingEnabled: resolvedSelection.thinkingEnabled,
          }}
          onSelectionChange={handleSelectionChange}
        />
      </div>
    );
  }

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
            {tagline && (
              <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>{tagline}</p>
            )}
            {(model.costMultiplier >= 0 || creditsDescription) && (
              <div className='mt-[2px] flex flex-col gap-0'>
                {model.costMultiplier >= 0 && (
                  <p className='text-[12px] leading-[18px] text-[#fe8b44]'>
                    {model.costMultiplier === 0 ? (
                      <Trans>No credit usage</Trans>
                    ) : (
                      t`${costDisplay} credit usage`
                    )}
                  </p>
                )}
                {creditsDescription && (
                  <p className='text-[12px] leading-[18px] text-[#fe8b44]'>
                    {creditsDescription}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {displayMode === 'combined' && hasSettings && (
        <>
          <div
            className={cn(
              'mx-[6px] h-0 border-black-clear-6-v2',
              dashedDividers ? 'border-t border-dashed' : 'border-t-[0.5px]',
            )}
          />
          <ModelCapabilityMenu
            model={capabilityModel}
            storedSelection={effectiveStoredSelection}
            onSelectionChange={handleSelectionChange}
          />
        </>
      )}
    </div>
  );
}
