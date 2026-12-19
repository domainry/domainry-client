import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CheckIcon, PlusAddIcon, SetUpFloatIcon, VerdentLogoIcon } from '@verdent/design/icons';
import { cn, OverlayScroll, Tooltip } from '@verdent/design/v2';
import type { AgentModel } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import type { ComponentType, MouseEvent, ReactNode } from 'react';
import { useRef, useState } from 'react';
import './ModelDropdown.css';
import { MenuItem, MenuPopoverContent } from '@/components/common/PopoverMenu';
import { getByokModelProviderLabel } from '@/utils/byokProviderLabel';
import { CustomModelDetails, detailCardClass } from './CustomModelDetails';

type RowIcon = ComponentType<{ className?: string }>;

const MODEL_DETAILS_OUTER_GAP = 4;

export interface AddedModelEntry {
  key: string;
  label: string;
  Icon: RowIcon;
  model: AgentModel;
  isLimitFree?: boolean;
  isSelected: boolean;
  legacyEffortLevel?: number;
  onLegacyEffortChange?: (level: number) => void;
  onSettingsChange?: () => void;
  onEffortLevelChange?: (effortLevel: string) => void;
}

interface InteractiveDetailsProps {
  children:
    | ReactNode
    | ((openEditor: (event: MouseEvent) => void, isDetailsOpen: boolean) => ReactNode);
  content: ReactNode;
  editorContent?: ReactNode;
  offset: number;
  triggerClassName?: string;
}

function InteractiveDetails({
  children,
  content,
  editorContent,
  offset,
  triggerClassName,
}: InteractiveDetailsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const open = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    setIsOpen(true);
  };
  const close = () => {
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
      setIsEditing(false);
    }, 120);
  };
  const openEditor = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    setIsEditing(true);
    setIsOpen(true);
  };

  return (
    <Tooltip
      closeDelay={0}
      disableAnimation
      content={
        <div onMouseEnter={open} onMouseLeave={close}>
          {isEditing && editorContent ? editorContent : content}
        </div>
      }
      delay={120}
      isDismissable={false}
      isOpen={isOpen}
      offset={offset}
      placement='right'
      triggerClassName={triggerClassName}
      classNames={{
        base: 'model-tier-details-popover !z-[100010] max-w-none',
        content:
          'relative z-[100010] max-w-none border-0 bg-transparent p-0 shadow-none before:hidden',
      }}
    >
      <div className='w-full' onMouseEnter={open} onMouseLeave={close}>
        {typeof children === 'function' ? children(openEditor, isOpen) : children}
      </div>
    </Tooltip>
  );
}

interface AddedModelRowProps {
  entry: AddedModelEntry;
  dashedDividers: boolean;
  detailsOffset: number;
  splitDetails: boolean;
  onSelect: () => void;
}

const agentRowClass = '!h-[30px] !rounded-[8px] !px-[8px] !py-[3px]';

function AddedModelRow({
  entry,
  dashedDividers,
  detailsOffset,
  splitDetails,
  onSelect,
}: AddedModelRowProps) {
  useLingui();
  const { Icon } = entry;
  if (entry.model.source === 'cli' && entry.model.cliAgentDisplayName) {
    const reason = window.praxisCliUnavailableReason?.(entry.key);
    return (
      <MenuItem
        className={cn(agentRowClass, !reason && 'hover:!bg-black-clear-4-v2')}
        disabled={!!reason}
        tooltip={reason}
        icon={<Icon className='size-4' />}
        label={entry.model.cliAgentDisplayName}
        isSelected={entry.isSelected}
        endContent={reason ? <span className='text-xs'>云端暂不可用</span>
          : entry.isSelected && <CheckIcon className='size-4 text-black-clear-85-v2' />}
        onClick={onSelect}
      />
    );
  }
  const modelBadgeLabel = entry.model.isCustom
    ? (getByokModelProviderLabel(entry.model) ?? t`Custom`)
    : undefined;
  return (
    <InteractiveDetails
      offset={detailsOffset}
      content={
        <CustomModelDetails
          dashedDividers={dashedDividers}
          displayMode={splitDetails ? 'preview' : 'combined'}
          legacyEffortLevel={entry.legacyEffortLevel}
          model={entry.model}
          onLegacyEffortChange={entry.onLegacyEffortChange}
          onSettingsChange={entry.onSettingsChange}
          onEffortLevelChange={entry.onEffortLevelChange}
        />
      }
      editorContent={
        splitDetails ? (
          <CustomModelDetails
            dashedDividers={dashedDividers}
            displayMode='editor'
            legacyEffortLevel={entry.legacyEffortLevel}
            model={entry.model}
            onLegacyEffortChange={entry.onLegacyEffortChange}
            onSettingsChange={entry.onSettingsChange}
            onEffortLevelChange={entry.onEffortLevelChange}
          />
        ) : undefined
      }
    >
      {(openEditor, isDetailsOpen) => (
        <MenuItem
          className='group !h-[30px] !rounded-[8px] !bg-transparent !px-[8px] !py-[3px] hover:!bg-black-clear-4-v2 [&>div]:!gap-[8px]'
          endContent={
            <span className='flex items-center gap-[8px]'>
              {entry.isSelected && <CheckIcon className='size-4 text-black-clear-85-v2' />}
              {splitDetails && (
                <button
                  className='hidden text-[12px] leading-[18px] text-black-clear-65-v2 group-hover:block'
                  type='button'
                  onClick={openEditor}
                >
                  <Trans>Edit</Trans>
                </button>
              )}
            </span>
          }
          icon={<Icon className='size-4' />}
          isHovered={isDetailsOpen}
          isSelected={entry.isSelected}
          label={
            <span className='flex min-w-0 items-center gap-[4px]'>
              <span className='truncate'>{entry.label}</span>
              {modelBadgeLabel && (
                <span className='inline-flex h-[14px] shrink-0 items-center justify-center rounded-[4px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[14px] text-black-clear-35-v2 whitespace-nowrap'>
                  {modelBadgeLabel}
                </span>
              )}
            </span>
          }
          labelClassName='!text-[12px] !leading-[18px] truncate'
          onClick={onSelect}
        />
      )}
    </InteractiveDetails>
  );
}

export interface ModelDropdownProps {
  addedModels?: readonly AddedModelEntry[];
  showChooseModel?: boolean;
  appearance?: 'default' | 'single-card';
  detailsAppearance?: 'default' | 'single-card';
  detailsInteraction?: 'combined' | 'split' | 'preview';
  onAddedModelSelect?: (key: string) => void;
  onChooseModel?: () => void;
  onConfigureCustomModel?: () => void;
}

export const ModelDropdown = observer(function ModelDropdown(props: ModelDropdownProps) {
  const {
    addedModels = [],
    showChooseModel: allowManagement = false,
    appearance = 'default',
    detailsAppearance = appearance,
    detailsInteraction = 'combined',
    onAddedModelSelect,
    onChooseModel,
    onConfigureCustomModel,
  } = props;
  useLingui();
  const showChooseModel = allowManagement && !addedModels.every(entry => entry.model.source === 'cli');
  const isSingleCard = appearance === 'single-card';
  const isDetailsSingleCard = detailsAppearance === 'single-card';
  const detailsOffset = isSingleCard ? MODEL_DETAILS_OUTER_GAP : 12;
  const splitDetails = detailsInteraction === 'split';
  const dashedDividers = isDetailsSingleCard;
  return (
    <MenuPopoverContent
      className='!w-full max-h-[380px] !gap-0'
      contentClassName={cn(
        isSingleCard
          ? '!w-[274px] !overflow-hidden !rounded-[12px] !bg-background-deck-overlay-modal-v2 !p-0'
          : '!w-[274px] !rounded-[12px] !bg-background-airbar-overlay-v2 !p-0',
      )}
    >
      <OverlayScroll
        className={cn(
          'min-h-0',
          showChooseModel ? 'max-h-[290px]' : 'max-h-[322px]',
          isSingleCard
            ? 'bg-transparent p-[6px]'
            : 'mx-[4px] mt-[4px] rounded-[12px] bg-background-chat-background-v2 p-[8px]',
        )}
        mode='thin'
        options={{ overflow: { x: 'hidden', y: 'scroll' } }}
      >
        <div className='flex flex-col gap-[2px]'>
          {addedModels.length > 0 && (
            <div className={cn('flex flex-col gap-[2px]')}>
              {addedModels.every(entry => entry.model.source === 'cli') && (
                <MenuItem
                  className={agentRowClass}
                  icon={<VerdentLogoIcon className='size-4' />}
                  label='Verdent'
                  disabled
                />
              )}
              {addedModels.map(entry => (
                <AddedModelRow
                  dashedDividers={isDetailsSingleCard}
                  detailsOffset={detailsOffset}
                  entry={entry}
                  key={entry.key}
                  splitDetails={splitDetails}
                  onSelect={() => onAddedModelSelect?.(entry.key)}
                />
              ))}
            </div>
          )}
        </div>
      </OverlayScroll>

      {showChooseModel && (
        <div
          className={cn(
            'flex w-full flex-col gap-[2px] py-[6px]',
            isSingleCard ? 'px-[6px]' : 'px-[12px]',
            isSingleCard &&
              'relative before:absolute before:inset-x-0 before:top-0 before:h-px before:origin-top before:scale-y-50 before:bg-black-clear-6-v2',
          )}
        >
          <InteractiveDetails
            offset={detailsOffset}
            content={
              <div className={detailCardClass}>
                <div className='flex flex-col gap-[4px] px-[6px] pt-[8px] pb-[3px]'>
                  <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                    <Trans>Choose which models appear in this list.</Trans>
                  </p>
                </div>
              </div>
            }
            triggerClassName='flex w-full'
          >
            <MenuItem
              className='!h-[30px] !rounded-[8px] !px-[8px] !py-[3px] [&>div]:!gap-[8px]'
              icon={<SetUpFloatIcon className='size-4 opacity-[0.65]' />}
              label={<Trans>Manage models</Trans>}
              labelClassName='!text-[12px] !leading-[18px] !text-black-clear-65-v2'
              onClick={onChooseModel}
            />
          </InteractiveDetails>
          <InteractiveDetails
            offset={detailsOffset}
            content={
              <div className={detailCardClass}>
                <div className='flex flex-col gap-[4px] px-[6px] pt-[8px] pb-[3px]'>
                  <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                    <Trans>配置模型服务地址，自动获取服务器模型列表。API Key 可选。</Trans>
                  </p>
                </div>
              </div>
            }
            triggerClassName='flex w-full'
          >
            <MenuItem
              className='!h-[30px] !rounded-[8px] !px-[8px] !py-[3px] [&>div]:!gap-[8px]'
              icon={<PlusAddIcon className='size-4 opacity-[0.65]' />}
              label={<Trans>配置模型服务</Trans>}
              labelClassName='!text-[12px] !leading-[18px] !text-black-clear-65-v2'
              onClick={onConfigureCustomModel}
            />
          </InteractiveDetails>
        </div>
      )}
    </MenuPopoverContent>
  );
});
