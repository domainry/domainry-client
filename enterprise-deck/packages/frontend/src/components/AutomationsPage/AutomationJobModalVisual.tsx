import { PresetAvatar, type AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowDownAIcon, CheckIcon, ClosureIcon } from '@verdent/design/icons';
import { Button, IconButton, LoadingLottie, Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { appController } from '../../models/AppController';
import type { AutomationsModel, AutomationManagerSessionOption } from './AutomationsModel';
import { AUTOMATION_PROMPT_MAX_CHARS } from './automationLimits';
import { SchedulePicker } from './SchedulePicker';
import { getAutomationTemplates } from './templates';

export const AutomationJobModalVisual = observer(function AutomationJobModalVisual({ model }: { model: AutomationsModel }) {
  useLingui();
  if (!model.modalDraft || !model.modalMode) return null;
  const draft = model.modalDraft;
  const title = model.modalMode === 'create' ? t`Create scheduled task` : t`Edit scheduled task`;
  const showWorkspaceSelector = false;

  const projects = appController.projects;
  const allWorkspaceIds = new Set<string>();
  for (const project of projects) {
    for (const workspace of project.workspaces) {
      if (workspace.id) allWorkspaceIds.add(workspace.id);
    }
  }
  const boundWorkspaceId = (draft.workspace_id ?? '').trim();
  const boundWorkspaceMissing =
    boundWorkspaceId.length > 0 && !allWorkspaceIds.has(boundWorkspaceId) && projects.length > 0;

  return (
    <div className={`flex ${'h-[300px]'} w-[560px] flex-col gap-[20px] rounded-[6px] ring-1 ring-inset ring-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-[20px] pb-[20px] pt-[24px] shadow-sm`}>
      <div className='flex shrink-0 items-start gap-[16px]'>
        <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
          <h2 className='truncate text-[16px] font-semibold leading-[24px] text-black-clear-100-v2'>{title}</h2>
          <p className='truncate text-[12px] leading-[18px] text-black-clear-55-v2'><Trans>Once created, it will appear in Automations.</Trans></p>
        </div>
        <TemplateDropdown model={model} />
        <IconButton
          aria-label='Close'
          size='sm'
          icon={<ClosureIcon size={16} />}
          className='size-[16px] min-w-[16px] bg-transparent p-0 text-black-clear-65-v2 data-[hover=true]:bg-transparent data-[hover=true]:text-black-clear-85-v2'
          onPress={() => model.closeModal()}
        />
      </div>
      <div className='flex h-[140px] shrink-0 flex-col gap-[4px]'>
        <div className='relative min-h-0 flex-1 rounded bg-black-clear-4-v2 px-[8px] py-[8px]'>
          <textarea
            aria-label='Prompt'
            value={draft.prompt}
            maxLength={AUTOMATION_PROMPT_MAX_CHARS + 1}
            onChange={event => model.setDraft({ prompt: event.target.value })}
            placeholder={t`Describe what this scheduled task should do`}
            className='h-full w-full resize-none bg-transparent text-[12px] leading-[18px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2'
          />
        </div>
        <div className='flex h-[16px] items-center justify-between text-[11px] leading-[16px]'>
          <span className={model.promptTooLong ? 'text-status-error-error-v2' : 'text-transparent'}>
            <Trans>Task description is too long.</Trans>
          </span>
          <span className={model.promptTooLong ? 'text-status-error-error-v2' : 'text-black-clear-35-v2'}>
            {model.promptLength}/{AUTOMATION_PROMPT_MAX_CHARS}
          </span>
        </div>
      </div>

      <div className='flex h-[32px] shrink-0 items-center justify-between gap-[16px]'>
        <div className='flex min-w-0 items-center gap-[12px]'>
          <ManagerSelect model={model} />
          <SchedulePicker
            value={draft.schedule_config}
            onChange={schedule_config => model.setDraft({ schedule_config })}
          />
        </div>
        <div className='flex shrink-0 items-center gap-[8px]'>
          <Button size='md' variant='secondary' className='!h-[32px] !min-h-[32px] min-w-[76px] px-[16px] text-[13px] font-semibold leading-[20px]' onPress={() => model.closeModal()}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            size='md'
            variant='primary'
            className='!h-[32px] !min-h-[32px] min-w-[75px] px-[16px] text-[13px] font-semibold leading-[20px]'
            isDisabled={model.modalSaveDisabled}
            isLoading={model.saving}
            spinner={<LoadingLottie theme='light' className='h-4 w-4' />}
            onPress={() => void model.saveModal()}
          >
            {model.saveButtonLabel === 'create' ? <Trans>Create</Trans> : model.saveButtonLabel === 'manager-create' ? <Trans>Ask Manager to Create</Trans> : model.saveButtonLabel === 'manager-modify' ? <Trans>Ask Manager to Modify</Trans> : <Trans>Save</Trans>}
          </Button>
        </div>
      </div>
    </div>
  );
});

function ManagerSelect({ model }: { model: AutomationsModel }) {
  const [open, setOpen] = useState(false);
  const selectedId = model.modalDraft?.manager_session_id ?? '';
  const selectedName = selectedId ? model.getManagerName(selectedId) : t`Select Manager`;
  return (
    <Popover placement='top-start' isOpen={open} onOpenChange={setOpen} style={{ zIndex: 100002 }}>
      <PopoverTrigger>
        <button
          type='button'
          className='flex h-[20px] max-w-[180px] items-center gap-[4px] rounded-[3px] border border-black-clear-6-v2 px-[6px] text-[12px] leading-[18px] text-black-clear-65-v2 hover:bg-black-clear-6-v2'
        >
          <span className='min-w-0 truncate'>{selectedName}</span>
          <DropdownArrow />
        </button>
      </PopoverTrigger>
      <PopoverContent className='!w-[218px] !min-w-[218px] !rounded-[6px] !border-none !bg-background-deck-overlay-modal-v2 !p-[6px] !shadow-lg'>
        <div className='flex w-[206px] flex-col gap-[2px]'>
          <div className='flex h-[24px] items-center gap-[4px] px-[6px] pb-[4px] pt-[4px] text-[11px] leading-[16px] text-black-clear-45-v2'>
            <span className='min-w-0 flex-1 truncate'><Trans>Manager</Trans></span>
          </div>
          <div className='flex max-h-[156px] flex-col gap-[2px] overflow-y-auto'>
            {model.managerSessions.map(session => (
              <button
                key={session.id}
                type='button'
                className='flex h-[24px] items-center gap-[4px] rounded-[4px] px-[6px] py-[3px] text-left text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-6-v2'
                onClick={() => {
                  model.setDraft({ manager_session_id: session.id });
                  setOpen(false);
                }}
              >
                <ManagerAvatar session={session} />
                <span className='min-w-0 flex-1 truncate'>{session.name}</span>
                <DropdownRowCheck selected={session.id === selectedId} />
              </button>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function TemplateDropdown({ model }: { model: AutomationsModel }) {
  const { i18n } = useLingui();
  const automationTemplates = getAutomationTemplates(i18n);
  const [open, setOpen] = useState(false);
  return (
    <Popover placement='bottom-end' isOpen={open} onOpenChange={setOpen} style={{ zIndex: 100002 }}>
      <PopoverTrigger>
        <button
          type='button'
          className='flex h-[20px] items-center justify-center whitespace-nowrap rounded-[3px] border border-black-clear-6-v2 bg-black-clear-6-v2 px-[6px] text-[12px] font-normal leading-[18px] text-black-clear-65-v2 hover:bg-black-clear-10-v2'
        >
          <Trans>Use template</Trans>
        </button>
      </PopoverTrigger>
      <PopoverContent className='!w-[344px] !min-w-[344px] !max-w-[344px] !rounded-[6px] !border-none !bg-background-deck-overlay-modal-v2 !p-[12px] !shadow-lg'>
        <div className='mx-[-8px] flex max-h-[166px] w-[336px] flex-col gap-[8px] overflow-y-auto px-[8px] [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-black-clear-15-v2 [&::-webkit-scrollbar-track]:bg-transparent'>
          {automationTemplates.map(template => (
            <button
              key={template.id}
              type='button'
              className='flex w-full shrink-0 flex-col rounded-[4px] bg-black-clear-4-v2 px-[12px] py-[10px] text-left hover:bg-black-clear-10-v2'
              onClick={() => {
                model.applyTemplate(template);
                setOpen(false);
              }}
            >
              <span className='w-full truncate text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>{template.title}</span>
              <span className='w-full truncate text-[12px] leading-[18px] text-black-clear-55-v2'>{template.description}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ManagerAvatar({ session }: { session: AutomationManagerSessionOption }) {
  if (session.avatar === 'custom' && session.customAvatar) {
    return <img src={session.customAvatar} alt='avatar' className='size-[14px] shrink-0 rounded-full object-cover' />;
  }

  return <PresetAvatar avatar={(session.avatar || 'green') as AvatarColor} size={14} className='shrink-0 rounded-full object-cover' />;
}

export function DropdownRowCheck({ selected }: { selected: boolean }) {
  return selected ? <CheckIcon size={14} className='shrink-0 text-black-clear-85-v2' /> : <span className='size-[14px] shrink-0' />;
}

export function DropdownArrow() {
  return <ArrowDownAIcon size={15} className='shrink-0 text-black-clear-85-v2' />;
}
