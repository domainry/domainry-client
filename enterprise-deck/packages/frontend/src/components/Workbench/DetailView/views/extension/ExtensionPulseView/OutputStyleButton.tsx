import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { AiDarkColorIcon } from '@verdent/design/icons';
import { useCallback } from 'react';

import { runOnManagerChatbox } from '../../../../../HomePage/HomeRightToolbar';
import { ipcService } from '../../../../../../services/IPCService';
import { logAi2uiClick, SKILL_NAME } from './shared';

export function OutputStyleButton() {
  const handleClick = useCallback(async () => {
    logAi2uiClick('output_style');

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

  return (
    <button type='button'
      onClick={handleClick}
      className='flex items-center gap-1 rounded-[3px] bg-black-clear-6-v2 px-1.5 py-px cursor-pointer hover:bg-black-clear-10-v2 transition-colors'
    >
      <AiDarkColorIcon size={14} className='text-black-clear-85-v2 [&_path]:fill-current' />
      <span className='text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
        <Trans>Edit style</Trans>
      </span>
    </button>
  );
}
