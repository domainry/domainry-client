import { Trans } from '@lingui/react/macro';
import { ArrowRightIcon, PlusAddIcon, SetUpFloatIcon } from '@verdent/design/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { type MouseEvent, type ReactNode, useState } from 'react';

function AddSkillMenuContent({
  title,
  description,
}: {
  title: ReactNode;
  description: ReactNode;
}) {
  return (
    <span className='min-w-0 flex flex-col leading-[18px]'>
      <span className='truncate text-[12px] font-normal text-black-clear-85-v2'>{title}</span>
      <span className='truncate text-[12px] font-normal text-black-clear-45-v2'>
        {description}
      </span>
    </span>
  );
}

function AddSkillMenuItem({
  title,
  description,
  onClick,
}: {
  title: ReactNode;
  description: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='flex w-full items-center justify-between rounded-[8px] p-[6px] text-left outline-none hover:bg-black-clear-4-v2'
    >
      <AddSkillMenuContent title={title} description={description} />
    </button>
  );
}

export function SkillsQuickActions({
  busy,
  onImport,
  onCreate,
  onMarketplace,
  onManage,
  inlineSubmenu = false,
}: {
  busy: boolean;
  onImport: () => void;
  onCreate: () => void;
  onMarketplace?: () => void;
  onManage?: () => void;
  /** Keep nested actions inside editor-owned popovers without moving focus. */
  inlineSubmenu?: boolean;
}) {
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

  const handleInlineTriggerMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    if (!inlineSubmenu) return;
    event.preventDefault();
    event.stopPropagation();
    setIsAddMenuOpen(open => !open);
  };

  const addButton = (
    <button
      type='button'
      aria-expanded={isAddMenuOpen}
      disabled={busy}
      onMouseDown={handleInlineTriggerMouseDown}
      onClick={inlineSubmenu ? event => event.stopPropagation() : undefined}
      className='flex h-[32px] w-full items-center gap-[6px] rounded-[6px] px-[6px] text-black-clear-85-v2 outline-none hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2 disabled:pointer-events-none disabled:opacity-45'
    >
      <PlusAddIcon size={14} aria-hidden className='shrink-0' />
      <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px]'>
        <Trans>Add Skill</Trans>
      </span>
      <ArrowRightIcon size={14} aria-hidden className='shrink-0 text-black-clear-45-v2' />
    </button>
  );

  const addMenuItems = (
    <div className='flex flex-col gap-[2px]' aria-busy={busy}>
      {onMarketplace ? (
        <AddSkillMenuItem
          title={<Trans>Add from Marketplace</Trans>}
          description={<Trans>Browse and install skills</Trans>}
          onClick={() => {
            setIsAddMenuOpen(false);
            onMarketplace();
          }}
        />
      ) : null}
      <AddSkillMenuItem
        title={<Trans>Import Skill</Trans>}
        description={<Trans>Select .zip or .skill files</Trans>}
        onClick={() => {
          setIsAddMenuOpen(false);
          onImport();
        }}
      />
      <AddSkillMenuItem
        title={<Trans>AI Creation</Trans>}
        description={<Trans>Will be created using Skill Creator</Trans>}
        onClick={() => {
          setIsAddMenuOpen(false);
          onCreate();
        }}
      />
    </div>
  );

  return (
    <div className='relative mt-[4px] flex shrink-0 flex-col gap-[2px] border-t-[0.5px] border-black-clear-6-v2 pt-[4px]'>
      {inlineSubmenu ? (
        <>
          {addButton}
          {isAddMenuOpen ? (
            <div
              role='menu'
              className='popover-dropdown absolute top-[4px] left-[calc(100%+8px)] z-[100001] w-[200px] p-[6px]'
            >
              {addMenuItems}
            </div>
          ) : null}
        </>
      ) : (
        <Popover
          placement='right-start'
          offset={8}
          triggerType='menu'
          isOpen={isAddMenuOpen}
          onOpenChange={setIsAddMenuOpen}
        >
          <PopoverTrigger>{addButton}</PopoverTrigger>
          <PopoverContent className='popover-dropdown w-[200px] p-[6px]'>
            {addMenuItems}
          </PopoverContent>
        </Popover>
      )}
      {onManage ? (
        <button
          type='button'
          onClick={onManage}
          className='flex h-[32px] w-full items-center gap-[6px] rounded-[6px] px-[6px] text-black-clear-85-v2 outline-none hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2'
        >
          <SetUpFloatIcon size={14} aria-hidden className='shrink-0' />
          <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px]'>
            <Trans>Manage Skills</Trans>
          </span>
        </button>
      ) : null}
    </div>
  );
}
