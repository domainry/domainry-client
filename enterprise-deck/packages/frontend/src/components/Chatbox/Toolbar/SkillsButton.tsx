import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { SidebarSkillsIcon } from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import { viewportStore } from '@/utils/viewport';

import { workbenchModel } from '../../Workbench/WorkbenchModel';
import type { ChatboxController } from '../ChatboxController';
import type { InputboxActionTelemetryContext } from '../logChatbox';
import { logInputboxClick } from '../logChatbox';
import { SkillsPopover } from './SkillsPopover';

export interface SkillsButtonProps {
  controller: ChatboxController;
  /** Match the model controls when the composer enters its compact width. */
  isCompact?: boolean;
  /** Scope supplied by the owning composer to keep multiple Chatboxes distinct. */
  testIdPrefix?: string;
  tooltipPlacement?: 'top' | 'bottom';
  getTelemetryContext?: () => InputboxActionTelemetryContext;
  onClick?: () => void;
}

export const SkillsButton = observer(
  ({
    controller,
    isCompact = false,
    testIdPrefix,
    tooltipPlacement = 'top',
    getTelemetryContext,
    onClick,
  }: SkillsButtonProps) => {
    useLingui();

    const [isOpen, setIsOpen] = useState(false);
    const tooltipPlacementValue = tooltipPlacement === 'top' ? 'top-start' : 'bottom-start';
    const skillsTriggerTestId = testIdPrefix
      ? `${testIdPrefix}-skills-trigger`
      : controller.managerMode
        ? 'skills-trigger-manager'
        : `skills-trigger-project-${controller.projectId ?? 'none'}`;
    const skillsPopoverTestId = testIdPrefix
      ? `${testIdPrefix}-skills-popover`
      : controller.managerMode
        ? 'skills-popover-manager'
        : `skills-popover-project-${controller.projectId ?? 'none'}`;

    const trigger = (
      <div
        data-toolbar-left-visible
        className={cn(
          'flex h-[20px] min-w-0 max-w-full items-center overflow-hidden rounded-[4px]',
          isCompact ? 'w-[20px] justify-center p-0' : 'gap-[4px] px-[4px]',
          'text-black-clear-65-v2 hover:bg-black-clear-4-v2',
        )}
      >
        <SidebarSkillsIcon size={14} className='shrink-0' />
        {!isCompact && (
          <span className='min-w-0 truncate text-[13px] leading-[20px] font-normal'>
            {t`Skills`}
          </span>
        )}
      </div>
    );
    const widthProbes = (
      <>
        <span
          aria-hidden
          data-toolbar-left-width-probe='full'
          className='pointer-events-none invisible absolute top-0 left-0 inline-flex h-[20px] w-max items-center gap-[4px] px-[4px] text-[13px] leading-[20px]'
        >
          <span className='size-[14px] shrink-0' />
          <span>{t`Skills`}</span>
        </span>
        <span
          aria-hidden
          data-toolbar-left-width-probe='compact'
          className='pointer-events-none invisible absolute top-0 left-0 size-[20px]'
        />
      </>
    );

    // An owning Manager surface can replace the inline picker with its config
    // panel. Mobile keeps using the full-screen Skills route.
    if (onClick || viewportStore.isMobile) {
      return (
        <button
          type='button'
          aria-label={t`Skills`}
          data-toolbar-left-adaptive-control
          data-testid={skillsTriggerTestId}
          data-onboarding-id='home-skills-button'
          className='relative flex min-w-[20px] max-w-full shrink items-center overflow-hidden outline-none ring-0'
          onClick={() => {
            logInputboxClick('inputbox_skills', getTelemetryContext?.() ?? {});
            if (onClick) {
              onClick();
            } else {
              workbenchModel.openMain('skills', {});
            }
          }}
        >
          {trigger}
          {widthProbes}
        </button>
      );
    }

    return (
      <Popover
        triggerScaleOnOpen={false}
        placement='bottom-start'
        shouldFlip
        isOpen={isOpen}
        onOpenChange={open => {
          setIsOpen(open);
          if (open) {
            logInputboxClick('inputbox_skills', getTelemetryContext?.() ?? {});
          }
        }}
      >
        <PopoverTrigger>
          <button
            type='button'
            aria-label={t`Skills`}
            data-toolbar-left-adaptive-control
            data-testid={skillsTriggerTestId}
            data-onboarding-id='home-skills-button'
            className='relative flex min-w-[20px] max-w-full shrink items-center overflow-hidden outline-none ring-0'
          >
            <Tooltip
              content={t`Use skills to add task-specific capabilities`}
              placement={tooltipPlacementValue}
              isDisabled={isOpen}
            >
              {trigger}
            </Tooltip>
            {widthProbes}
          </button>
        </PopoverTrigger>
        <PopoverContent
          className='popover-dropdown p-[6px] w-[240px]'
          aria-label={t`Skills`}
          data-testid={skillsPopoverTestId}
        >
          <SkillsPopover controller={controller} onClose={() => setIsOpen(false)} />
        </PopoverContent>
      </Popover>
    );
  },
);
