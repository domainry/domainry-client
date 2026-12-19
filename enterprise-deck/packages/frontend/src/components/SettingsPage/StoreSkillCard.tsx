import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { LoadingIcon, PlusAddIcon } from '@verdent/design/icons';
import { IconButton, Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { StoreSkillData } from '@verdent/main/types';
import { useState } from 'react';
import { SkillCard } from './SkillCard';
import { skillCardActionIconButtonProps } from './skillCardActionIconButtonProps';
import { getSkillDescription } from './skillDescriptionI18n';

interface StoreSkillCardProps {
  skill: StoreSkillData;
  highlights?: [number, number][];
  onInstall: () => void;
  onInstallAndApply?: () => void;
  installing?: boolean;
  onView: () => void;
}

export const StoreSkillCard = ({
  skill,
  highlights,
  onInstall,
  onInstallAndApply,
  installing,
  onView,
}: StoreSkillCardProps) => {
  const { i18n } = useLingui();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  const actionButton = onInstallAndApply ? (
    <Popover placement='bottom-end' isOpen={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
      <PopoverTrigger>
        <IconButton
          {...skillCardActionIconButtonProps}
          data-testid={`store-skill-card-${skill.id}-install-menu`}
          icon={installing ? <LoadingIcon className='animate-spin' /> : <PlusAddIcon />}
          tooltip={t`Install`}
          isDisabled={installing}
        />
      </PopoverTrigger>
      <PopoverContent className='p-[6px] min-w-[60px]'>
        <div className='flex flex-col gap-[2px]'>
          <button
            type='button'
            className='w-full px-[6px] py-[3px] text-left text-[12px] leading-[18px] text-black-clear-85-v2 rounded-[4px] hover:bg-black-clear-6-v2'
            onClick={onInstallAndApply}
            data-testid={`store-skill-card-${skill.id}-install-and-apply`}
          >
            {t`Install and apply`}
          </button>
          <button
            type='button'
            className='w-full px-[6px] py-[3px] text-left text-[12px] leading-[18px] text-black-clear-85-v2 rounded-[4px] hover:bg-black-clear-6-v2'
            onClick={onInstall}
            data-testid={`store-skill-card-${skill.id}-install-only`}
          >
            {t`Install only`}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  ) : (
    <IconButton
      {...skillCardActionIconButtonProps}
      data-testid={`store-skill-card-${skill.id}-install-only`}
      icon={installing ? <LoadingIcon className='animate-spin' /> : <PlusAddIcon />}
      tooltip={t`Install`}
      onPress={onInstall}
      isDisabled={installing}
    />
  );

  return (
    <SkillCard
      testId={`store-skill-card-${skill.id}`}
      skillId={skill.id}
      skillName={skill.name}
      name={skill.displayName}
      description={getSkillDescription(skill, i18n)}
      iconDark={skill.iconDark}
      iconLight={skill.iconLight}
      highlights={highlights}
      onView={onView}
      customAction={actionButton}
      forceShowActions={isPopoverOpen}
    />
  );
};
