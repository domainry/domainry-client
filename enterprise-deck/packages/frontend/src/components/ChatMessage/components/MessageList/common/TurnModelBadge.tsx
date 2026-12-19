import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import { getModelDisplayNameParts } from '@/components/ModelSelector/modelDisplayName';
import { appController } from '@/models/AppController';
import { getModelIcon, getModelIconByModelId } from '@/utils/modelIconMapping';
import { findPreferredModelByKey } from '@/utils/modelLookup';

export const TurnModelBadge = observer(function TurnModelBadge({
  model,
  isEcoModel,
  className,
}: {
  model: string;
  isEcoModel?: boolean;
  className?: string;
}) {
  useLingui();
  // Usage records carry the runtime alias; selectors store the scoped key.
  const modelKey = model.startsWith('byok:') ? model.replace(/ custom$/, '') : model;
  const configuredModel =
    isEcoModel === undefined
      ? appController.agentModels?.find(item => item.key === modelKey)
      : findPreferredModelByKey(appController.agentModels ?? [], modelKey, isEcoModel);
  const provider = appController.byokProviders?.find(item => modelKey.startsWith(`byok:${item.id}:`));
  const savedModel = provider?.models.find(item => item.key === modelKey);
  const fallbackLabel = modelKey.replace(/^byok:[^:]+:/, '');
  const displayModel = getModelDisplayNameParts(
    configuredModel?.label ?? savedModel?.displayName ?? savedModel?.label ?? fallbackLabel,
    isEcoModel ?? configuredModel?.isEcoModel === true,
    configuredModel?.providerLabel ?? provider?.name ?? provider?.displayName,
    configuredModel?.isLimitFree === true,
  );
  const displayModelText = `${displayModel.label}${displayModel.suffix}`;
  const icon = configuredModel?.icon ?? savedModel?.icon;
  const ModelIcon = icon ? getModelIcon(icon) : getModelIconByModelId(fallbackLabel);

  return (
    <Tooltip content={t`Model used this turn：${displayModelText}`}>
      <button
        type='button'
        data-testid='turn-model'
        className={cn(
          'inline-flex h-5 max-w-40 items-center gap-1 truncate rounded-[6px] px-1.5 text-[11px] leading-none',
          'text-black-clear-45-v2 hover:bg-black-clear-5-v2 hover:text-black-clear-65-v2',
          className,
        )}
      >
        <ModelIcon
          aria-hidden
          data-testid='turn-model-icon'
          className='size-3.5 shrink-0 text-black-clear-45-v2'
        />
        <span className='min-w-0 truncate'>{displayModel.label}</span>
        {displayModel.suffix && (
          <span className='shrink-0 whitespace-pre'>{displayModel.suffix}</span>
        )}
      </button>
    </Tooltip>
  );
});
