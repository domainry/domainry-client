import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { HintiFillingIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback } from 'react';

import { taskflowRenderStore } from '../../../../../../verdent-json-render/taskflow';
import { runOnManagerChatbox } from '../../../../../HomePage/HomeRightToolbar';
import { ipcService } from '../../../../../../services/IPCService';
import { logAi2uiClick, SKILL_NAME } from './shared';

export const NewStyleCard = observer(function NewStyleCard() {
  const handleRegenerate = useCallback(async () => {
    logAi2uiClick('regenerate_style');

    const globalSkills = await ipcService.skills.getSkills();
    const skill = globalSkills.find(s => s.id === SKILL_NAME || s.name === SKILL_NAME);

    const skillId = skill?.id ?? SKILL_NAME;
    const skillLabel = skill?.name ?? SKILL_NAME;
    const description = skill?.description ?? '';

    runOnManagerChatbox(controller => {
      controller.editor
        .chain()
        .focus()
        .insertContent([
          {
            type: 'mention',
            attrs: {
              type: 'skill',
              title: 'Edit pulse style',
              text: skillLabel,
              skillId,
              description,
            },
          },
          { type: 'text', text: ' ' },
        ])
        .setMentionHint(t`Describe how you want to see progress and results.`)
        .run();
    });
  }, []);

  const handleSaveStyle = useCallback(() => {
    logAi2uiClick('save_style');
    const templateId = taskflowRenderStore.templateId ?? crypto.randomUUID();
    const displayName = taskflowRenderStore.renderTitle ?? undefined;
    ipcService.taskflowRender.saveTemplate(templateId, displayName).then(() => {
      taskflowRenderStore.refreshTemplateCount();
    });
  }, []);

  if (!taskflowRenderStore.showNewStyleCard) return null;

  return (
    <div className='flex flex-col gap-3 items-end p-2 rounded-[6px] mb-4 border border-[rgba(56,123,255,0.2)] backdrop-blur-[15px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)] bg-[linear-gradient(90deg,rgba(56,123,255,0.2)_0%,rgba(56,123,255,0.2)_100%),linear-gradient(90deg,rgba(255,255,255,0.3)_0%,rgba(255,255,255,0.3)_100%)] dark:bg-[linear-gradient(90deg,rgba(56,123,255,0.2)_0%,rgba(56,123,255,0.2)_100%),linear-gradient(90deg,rgba(0,0,0,0.3)_0%,rgba(0,0,0,0.3)_100%)]'>
      <div className='flex gap-1.5 items-start w-full'>
        <div className='flex items-center py-0.5 shrink-0'>
          <HintiFillingIcon size={16} className='text-status-info-info-v2' />
        </div>
        <p className='flex-1 text-[12px] leading-[18px] text-black-clear-85-v2'>
          <Trans>Your style is ready. Save it or keep adjusting.</Trans>
        </p>
      </div>
      <div className='flex gap-1.5 items-start'>
        <button type='button'
          onClick={handleRegenerate}
          className='flex items-center rounded-[3px] bg-black-clear-6-v2 px-1.5 h-5 cursor-pointer hover:bg-black-clear-10-v2 transition-colors'
        >
          <span className='text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
            <Trans>Adjust</Trans>
          </span>
        </button>
        <button type='button'
          onClick={handleSaveStyle}
          className='flex items-center rounded-[3px] bg-button-solid-main-v2 px-1.5 h-5 cursor-pointer hover:bg-button-solid-main-hover-v2 transition-colors'
        >
          <span className='text-[12px] font-semibold leading-[18px] text-white-clear-100-v2 whitespace-nowrap'>
            <Trans>Save style</Trans>
          </span>
        </button>
      </div>
    </div>
  );
});
