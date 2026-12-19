import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { AddIcon, CheckIcon, DeleteIcon } from '@verdent/design/icons';
import { Modal, Popover, PopoverTrigger } from '@verdent/design/v2';
import type { TemplateSummary } from '@verdent/shared';
import { MoreIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';

import { taskflowRenderStore } from '../../../../../../verdent-json-render/taskflow';
import { ipcService } from '../../../../../../services/IPCService';
import { logAi2uiClick } from './shared';
import { MenuDivider, MenuItem, MenuPopoverContent } from '../../../../../Sidebar/MenuItem';

export const OutputStyleMenu = observer(function OutputStyleMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);

  const activeTemplateId = taskflowRenderStore.templateId;

  const refreshTemplates = useCallback(() => {
    ipcService.taskflowRender.listTemplates().then((list: TemplateSummary[]) => {
      setTemplates(list);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    refreshTemplates();
  }, [isOpen, refreshTemplates]);

  const handleSelectTemplate = useCallback(async (templateId: string) => {
    setIsOpen(false);
    const result = await ipcService.taskflowRender.requestSwitch(templateId);
    if (result.switched) return;
    if (!result.needsConfirm) return;
    // Live buffer has unsaved Agent edits; ask the user whether to discard.
    const confirmed = await Modal.confirm({
      size: 'xs',
      className: 'max-w-[320px]',
      title: t`Unsaved style`,
      description: t`Your current style hasn't been saved. Discard it and switch?`,
      footerLayout: 'horizontal',
      confirmText: t`Discard and switch`,
      cancelText: t`Stay`,
    });
    if (!confirmed) return;
    await ipcService.taskflowRender.requestSwitch(templateId, { discardLive: true });
  }, []);

  const handleCreateNewStyle = useCallback(() => {
    setIsOpen(false);
    logAi2uiClick('create_new_style');
    ipcService.taskflowRender.remove();
  }, []);

  const handleDeleteTemplate = useCallback(async (tpl: TemplateSummary) => {
    setIsOpen(false);
    const confirmed = await Modal.confirm({
      size: 'xs',
      className: 'max-w-[280px]',
      title: t`Delete confirmation`,
      description: t`This action cannot be undone.`,
      footerLayout: 'horizontal',
      confirmText: t`Delete`,
      cancelText: t`Cancel`,
    });
    if (!confirmed) return;
    const wasActive = tpl.id === taskflowRenderStore.templateId;
    await ipcService.taskflowRender.deleteTemplate(tpl.id);
    taskflowRenderStore.refreshTemplateCount();
    const list = await ipcService.taskflowRender.listTemplates();
    setTemplates(list);
    if (wasActive && list.length > 0) {
      ipcService.taskflowRender.loadTemplate(list[0].id);
    }
  }, []);

  return (
    <Popover
      placement='bottom-end'
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      triggerScaleOnOpen={false}
      shouldBlockScroll={false}
    >
      <PopoverTrigger>
        <button type='button' className='flex items-center justify-center cursor-pointer text-black-clear-45-v2 hover:text-black-clear-65-v2 transition-colors'>
          <MoreIcon size={14} />
        </button>
      </PopoverTrigger>
      <MenuPopoverContent>
        {templates.map(tpl => (
          <TemplateMenuItem
            key={tpl.id}
            template={tpl}
            isSelected={tpl.id === activeTemplateId}
            onSelect={() => handleSelectTemplate(tpl.id)}
            onDelete={() => handleDeleteTemplate(tpl)}
          />
        ))}
        <MenuDivider />
        <MenuItem
          icon={<AddIcon size={14} />}
          label={<Trans>Create new style</Trans>}
          onClick={handleCreateNewStyle}
        />
      </MenuPopoverContent>
    </Popover>
  );
});

function TemplateMenuItem({
  template,
  isSelected,
  onSelect,
  onDelete,
}: {
  template: TemplateSummary;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      type='button'
      role='radio'
      aria-checked={isSelected}
      className='group/tpl flex items-center gap-[4px] min-w-[40px] h-[24px] px-[6px] py-[3px] rounded-[4px] w-full hover:bg-black-clear-6-v2 transition-colors cursor-pointer'
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span className='flex-1 text-[12px] leading-[18px] font-normal text-black-clear-85-v2 text-left truncate'>
        {template.name ?? template.id}
      </span>
      <div className='flex items-center gap-[8px] shrink-0'>
        <span
          className={`text-black-clear-45-v2 hover:text-black-clear-85-v2 transition-colors ${hovered ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          onClick={e => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <DeleteIcon size={14} />
        </span>
        {isSelected && (
          <span className='w-[14px] flex items-center justify-center'>
            <CheckIcon size={14} className='text-black-clear-85-v2' />
          </span>
        )}
      </div>
    </button>
  );
}
