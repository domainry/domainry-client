import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@verdent/design';
import { useState } from 'react';

import { motionVariants } from '../../../utils/motionVariants';

export type RunningMode = 'auto-run' | 'normal' | 'bypass-permissions' | 'plan';

export interface RunningModeSwitcherProps {
  value?: RunningMode;
  onChange?: (value: RunningMode) => void;
}

export const RunningModeSwicher = ({ value = 'auto-run', onChange }: RunningModeSwitcherProps) => {
  useLingui();
  const [selectedMode, setSelectedMode] = useState(value);

  const modes: { key: RunningMode; label: string }[] = [
    { key: 'auto-run', label: t`Auto-Run` },
    { key: 'normal', label: t`Normal` },
    { key: 'bypass-permissions', label: t`Bypass-Permissions` },
    { key: 'plan', label: t`Plan` },
  ];

  const handleSelectionChange = (key: string) => {
    const selectedItem = modes.find(mode => mode.key === key);
    if (selectedItem) {
      setSelectedMode(selectedItem.key as RunningMode);
      onChange?.(selectedItem.key as RunningMode);
    }
  };

  return (
    <Dropdown
      className='popover'
      motionProps={{
        variants: motionVariants.springScale,
      }}
    >
      <DropdownTrigger>
        <Button
          className='border border-solid border-default-200 h-8 text-foreground-600 outline-none gap-0'
          variant='light'
          disableAnimation
          size='sm'
          radius='full'
        >
          <span>{modes.find(mode => mode.key === selectedMode)?.label}</span>
          <ChevronDownIcon className='w-[14px] h-[14px] ml-1 stroke-foreground-400' />
        </Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t`Running mode selection`}
        selectionMode='single'
        variant='flat'
        disableAnimation
        selectedKeys={[modes.find(mode => mode.key === selectedMode)?.key || 'auto-run']}
        onSelectionChange={keys => {
          const selectedKey = Array.from(keys)[0] as string;
          handleSelectionChange(selectedKey);
        }}
      >
        {modes.map(mode => (
          <DropdownItem key={mode.key}>{mode.label}</DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
};
