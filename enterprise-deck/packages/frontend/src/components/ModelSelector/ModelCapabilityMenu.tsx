import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowRightIcon } from '@verdent/design/icons';
import { Popover, PopoverTrigger, Switch } from '@verdent/design/v2';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MenuPopoverContent, MenuRadioItem } from '@/components/common/PopoverMenu';
import {
  hasContextWindowCapability,
  hasEffortCapability,
  hasFastModeCapability,
  resolveModelCapabilitySelection,
  type ModelCapabilityModel,
} from '@/utils/modelCapabilityOptions';
import type { StoredModelCapabilitySelection } from '@/utils/modelCapabilitySelectionStorage';
import { formatThinkingLevelLabel, ModelThinkingOptions } from './ModelThinkingOptions';

function CapabilitySubmenu({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeTimerRef.current), []);

  const openMenu = () => {
    clearTimeout(closeTimerRef.current);
    setIsOpen(true);
  };
  const closeMenu = () => {
    clearTimeout(closeTimerRef.current);
    setIsOpen(false);
  };
  const scheduleClose = () => {
    clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setIsOpen(false), 150);
  };

  return (
    <div onMouseEnter={openMenu} onMouseLeave={scheduleClose}>
      <Popover
        isOpen={isOpen}
        onOpenChange={open => (open ? openMenu() : closeMenu())}
        placement='right-start'
        offset={4}
        disableAnimation
        triggerScaleOnOpen={false}
        classNames={{ base: 'model-tier-details-popover !z-[100020]' }}
      >
        <PopoverTrigger>
          <button type='button' className='popover-dropdown-item w-full'>
            <span className='flex-1 text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
              {label}
            </span>
            <span className='flex items-center gap-[4px] text-black-clear-45-v2'>
              <span className='text-[12px] leading-[18px]'>{value}</span>
              <ArrowRightIcon className='size-[14px]' />
            </span>
          </button>
        </PopoverTrigger>
        <MenuPopoverContent className='max-h-[480px] w-[160px] overflow-y-auto'>
          <div
            className='flex flex-col gap-[2px]'
            onMouseEnter={openMenu}
            onMouseLeave={scheduleClose}
          >
            <div className='px-[6px] py-[4px] text-[11px] leading-[16px] text-black-clear-45-v2'>
              {label}
            </div>
            {children(closeMenu)}
          </div>
        </MenuPopoverContent>
      </Popover>
    </div>
  );
}

interface ModelCapabilityMenuProps {
  model: ModelCapabilityModel;
  storedSelection: StoredModelCapabilitySelection;
  onSelectionChange: (selection: StoredModelCapabilitySelection) => void;
}

export function ModelCapabilityMenu({
  model,
  storedSelection,
  onSelectionChange,
}: ModelCapabilityMenuProps) {
  useLingui();
  const selection = resolveModelCapabilitySelection(model, storedSelection);
  const effort = model.effortLevels?.find(option => option.level === selection.effortLevel);
  const context = model.contextWindows?.find(
    option => option.tokens === selection.contextWindowTokens,
  );
  return (
    <div className='flex flex-col gap-[2px]'>
      {hasEffortCapability(model) && (
        <CapabilitySubmenu
          label={t`Thinking effort`}
          value={
            selection.thinkingEnabled === false
              ? t`Off`
              : effort && formatThinkingLevelLabel(effort.label)
          }
        >
          {close => (
            <ModelThinkingOptions
              model={model}
              storedSelection={storedSelection}
              onSelectionChange={next => {
                onSelectionChange(next);
                close();
              }}
            />
          )}
        </CapabilitySubmenu>
      )}
      {hasContextWindowCapability(model) && (
        <CapabilitySubmenu label={t`Context window`} value={context?.display}>
          {close =>
            model.contextWindows?.map(option => (
              <MenuRadioItem
                key={option.tokens}
                label={option.display}
                isSelected={selection.contextWindowTokens === option.tokens}
                onClick={() => {
                  onSelectionChange({ ...storedSelection, contextWindowTokens: option.tokens });
                  close();
                }}
              />
            ))
          }
        </CapabilitySubmenu>
      )}
      {hasFastModeCapability(model) && (
        <div className='flex h-[30px] items-center justify-between px-[6px] text-[12px] leading-[18px] text-black-clear-85-v2'>
          <span>{t`Fast`}</span>
          <Switch
            aria-label={t`Fast`}
            size='xs'
            isSelected={selection.fastModeEnabled === true}
            onValueChange={value =>
              onSelectionChange({ ...storedSelection, fastModeEnabled: value })
            }
          />
        </div>
      )}
    </div>
  );
}
