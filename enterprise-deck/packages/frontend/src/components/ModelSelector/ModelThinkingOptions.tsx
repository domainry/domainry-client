import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { MenuRadioItem } from '@/components/common/PopoverMenu';
import {
  formatEffortLevelLabel,
  resolveModelCapabilitySelection,
  shouldShowThinkingToggle,
  withDefaultContextWindowSelection,
  type ModelCapabilityModel,
} from '@/utils/modelCapabilityOptions';
import type { StoredModelCapabilitySelection } from '@/utils/modelCapabilitySelectionStorage';

export function formatThinkingLevelLabel(label: string): string {
  switch (label.toLowerCase()) {
    case 'low':
      return t`Low`;
    case 'medium':
      return t`Medium`;
    case 'high':
      return t`High`;
    case 'max':
      return t`Max`;
    case 'on':
      return t`On`;
    default:
      return formatEffortLevelLabel(label);
  }
}

interface ModelThinkingOptionsProps {
  model: ModelCapabilityModel;
  storedSelection: StoredModelCapabilitySelection;
  onSelectionChange: (selection: StoredModelCapabilitySelection) => void;
}

export function ModelThinkingOptions({
  model,
  storedSelection,
  onSelectionChange,
}: ModelThinkingOptionsProps) {
  useLingui();
  const selection = resolveModelCapabilitySelection(model, storedSelection);
  return (
    <div role='radiogroup' aria-label={t`Thinking effort`} className='flex flex-col gap-[2px]'>
      {shouldShowThinkingToggle(model) && (
        <MenuRadioItem
          label={t`Off`}
          isSelected={selection.thinkingEnabled === false}
          onClick={() => onSelectionChange({ ...storedSelection, thinkingEnabled: false })}
        />
      )}
      {model.effortLevels?.map(option => (
        <MenuRadioItem
          key={option.level}
          label={formatThinkingLevelLabel(option.label)}
          isSelected={
            selection.thinkingEnabled !== false && selection.effortLevel === option.level
          }
          onClick={() =>
            onSelectionChange({
              ...withDefaultContextWindowSelection(model, storedSelection),
              thinkingEnabled: true,
              effortLevel: option.level,
            })
          }
        />
      ))}
    </div>
  );
}
