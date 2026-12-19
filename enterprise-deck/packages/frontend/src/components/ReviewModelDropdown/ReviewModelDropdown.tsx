import {
  MenuDivider,
  MenuItem,
  MenuPopoverContent,
} from '@/components/common/PopoverMenu';
import { appController } from '@/models/AppController';
import { getByokProviderLabel } from '@/utils/byokProviderLabel';
import { getModelIcon, getModelIconByModelId } from '@/utils/modelIconMapping';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { BalanceIcon, CheckIcon, SetUpFloatIcon } from '@verdent/design/icons';
import { IconButton, Popover, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import type { FC, ReactNode } from 'react';
import { useState } from 'react';

const ModelRow = ({ modelKey }: { modelKey: string }) => {
  const allModels = appController.agentModels || [];
  const model = allModels.find(m => m.key === modelKey);
  const Icon = model?.isCustom
    ? getModelIconByModelId(model.key, model.icon)
    : getModelIcon(model?.icon || 'default');
  const providerLabel = model?.isCustom
    ? (getByokProviderLabel(model.providerType) ?? t`Custom`)
    : undefined;
  return (
    <div className='flex items-center gap-1 h-[18px] w-full'>
      <Icon className='w-3.5 h-3.5 shrink-0' />
      <span className='text-[12px] text-black-clear-85-v2 leading-[18px] flex-1'>
        {model?.label || modelKey}
      </span>
      {providerLabel && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap'>
          {providerLabel}
        </span>
      )}
      {model?.contextWindow && (
        <span className='text-[11px] text-black-clear-45-v2 leading-4'>{model.contextWindow}</span>
      )}
    </div>
  );
};

const SourceTooltipContent = ({
  models,
  multiModel,
}: {
  models: string[];
  multiModel: boolean;
}) => {
  useLingui();
  const displayModels = multiModel ? models : models.slice(0, 1);

  return (
    <div className='flex flex-col gap-2 p-1.5 max-w-[240px]'>
      <div className='flex flex-col gap-0.5'>
        <div className='text-[11px] text-black-clear-65-v2 leading-4'>
          <Trans>An optimal blend of performance and cost</Trans>
        </div>
        <div className='text-[11px] text-[#f79e42] leading-4'>
          <Trans>1× credit usage</Trans>
        </div>
      </div>
      <div className='flex flex-col gap-1'>
        {displayModels.map(key => (
          <ModelRow key={key} modelKey={key} />
        ))}
      </div>
    </div>
  );
};

export type ReviewSource = 'default' | 'user';

interface ReviewModelDropdownProps {
  children: ReactNode;
  selectedSource: ReviewSource;
  onSourceChange: (source: ReviewSource) => void;
  onModelClick?: () => void;
}

export const ReviewModelDropdown: FC<ReviewModelDropdownProps> = observer(
  ({ children, selectedSource, onSourceChange, onModelClick }) => {
    useLingui();
    const [isOpen, setIsOpen] = useState(false);
    const reviewerConfig = appController.reviewerConfig;
    const defaultModels = Array.isArray(reviewerConfig?.defaultModels)
      ? reviewerConfig.defaultModels
      : [];
    const userModels = Array.isArray(reviewerConfig?.userModels) ? reviewerConfig.userModels : [];
    const multiModel = reviewerConfig?.multiModel ?? true;

    const allModels = appController.agentModels || [];
    const allModelKeys = new Set(allModels.map(m => m.key));
    const hasRetiredModel = userModels.some(key => !allModelKeys.has(key));

    const getModelLabels = (models: string[]) => {
      const display = multiModel ? models : models.slice(0, 1);
      return display
        .map(key => {
          const m = allModels.find(a => a.key === key);
          return m?.label || key;
        })
        .join(', ');
    };

    const modelLabels =
      selectedSource === 'default' ? getModelLabels(defaultModels) : getModelLabels(userModels);
    const descriptionText =
      selectedSource === 'default'
        ? `${t`Default model`}: ${modelLabels}`
        : `${t`User model`}: ${modelLabels}`;

    const panelWidth = multiModel ? 285 : 190;

    const sources: {
      key: ReviewSource;
      label: string;
      models: string[];
      disabled: boolean;
      iconColor: string;
    }[] = [
      {
        key: 'default',
        label: t`Default`,
        models: defaultModels,
        disabled: defaultModels.length === 0,
        iconColor: 'text-black-clear-100-v2',
      },
      {
        key: 'user',
        label: t`User`,
        models: userModels,
        disabled: userModels.length === 0 || hasRetiredModel,
        iconColor: 'text-primary',
      },
    ];

    return (
      <Popover
        triggerScaleOnOpen={false}
        placement='bottom-end'
        isOpen={isOpen}
        onOpenChange={setIsOpen}
      >
        <PopoverTrigger>{children}</PopoverTrigger>
        <MenuPopoverContent style={{ width: panelWidth }}>
          <div className='flex h-[30px] items-center justify-between px-[6px] py-[3px]'>
            <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
              <Trans>Code Review Model</Trans>
            </span>
            <IconButton
              size={20}
              icon={<SetUpFloatIcon />}
              className='text-black-clear-25-v2 data-[hover=true]:text-black-clear-45-v2'
              aria-label={t`Open code review settings`}
              onPress={() => {
                appController.openSettings('reviewer');
                setIsOpen(false);
              }}
            />
          </div>

          {sources.map(source => {
            const isSelected = selectedSource === source.key;
            return (
              <Tooltip
                key={source.key}
                content={<SourceTooltipContent models={source.models} multiModel={multiModel} />}
                placement='right'
                delay={200}
                closeDelay={0}
                isDismissable={false}
                className='rounded-md border border-black-clear-6-v2 shadow-md'
                triggerClassName='flex w-full'
                isDisabled={source.disabled}
              >
                <MenuItem
                  icon={<BalanceIcon className={`size-3.5 ${source.iconColor}`} />}
                  label={source.label}
                  disabled={source.disabled}
                  isHovered={isSelected}
                  endContent={
                    <div className='flex items-center gap-1'>
                      {multiModel && (
                        <span className='shrink-0 text-[11px] leading-4 text-black-clear-45-v2'>
                          multi-model
                        </span>
                      )}
                      {isSelected && (
                        <CheckIcon className='size-3.5 shrink-0 text-black-clear-85-v2' />
                      )}
                    </div>
                  }
                  onClick={() => {
                    onModelClick?.();
                    onSourceChange(source.key);
                    setIsOpen(false);
                  }}
                />
              </Tooltip>
            );
          })}

          <MenuDivider />
          <div className='flex min-h-[30px] items-center px-[6px] py-[3px]'>
            <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
              {descriptionText}
            </span>
          </div>
        </MenuPopoverContent>
      </Popover>
    );
  },
);
