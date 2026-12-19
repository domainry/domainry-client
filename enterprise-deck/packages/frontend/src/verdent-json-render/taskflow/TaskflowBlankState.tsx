import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { AiFullIcon, ArrowRightIcon, PulseIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback } from 'react';

import { runOnManagerChatbox } from '../../components/HomePage/HomeRightToolbar';
import { ipcService } from '../../services/IPCService';
import { taskflowRenderStore } from './store';

const SKILL_NAME = 'edit-pulse-style';

/**
 * Blank state shown when taskflow.render.json has no spec.
 *
 * Two variants:
 * - "Create your style"  → templates exist (count > 0) but none selected
 * - "No updates yet"     → no templates at all
 */
export const TaskflowBlankState = observer(function TaskflowBlankState() {
  const hasTemplates = taskflowRenderStore.templateCount > 0;

  const handleAction = useCallback(async (prompt?: string) => {
    const globalSkills = await ipcService.skills.getSkills();
    const skill = globalSkills.find(s => s.id === SKILL_NAME || s.name === SKILL_NAME);

    const skillId = skill?.id ?? SKILL_NAME;
    const skillLabel = skill?.name ?? SKILL_NAME;
    const description = skill?.description ?? '';

    // Route into the manager chatbox via the live editor (so skill mention
    // pill + hint render correctly), switching the workbench main to the
    // target manager session if needed.
    const routed = runOnManagerChatbox(controller => {
      const content = [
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
      ];

      // Clear any existing content first when a prompt is provided, so we
      // don't append after stale draft text.
      const chain = controller.editor.chain().focus();
      if (prompt) {
        chain.clearContent();
      }
      chain.insertContent(content).setMentionHint(
        prompt ? null : t`Describe how you want to see progress and results.`,
      );
      if (prompt) {
        chain.insertContent(prompt);
      }
      chain.run();
    });
    if (!routed) {
      console.warn('[TaskflowBlankState] no manager session available');
    }
  }, []);

  return (
    <div className='h-full flex flex-col items-center justify-center gap-3 pb-1'>
      <PulseIcon size={28} className='text-black-clear-25-v2' />
      <div className='flex flex-col items-center gap-1 text-center'>
        <p className='text-[12px] font-medium leading-[18px] text-black-clear-45-v2'>
          {hasTemplates ? <Trans>Create your style</Trans> : <Trans>No activity yet</Trans>}
        </p>
        <p className='text-[11px] leading-4 text-black-clear-25-v2 w-[200px]'>
          <Trans>
            Set Up Your View See live progress and results in the format that works best for you.
            Customize Your View
          </Trans>
        </p>
      </div>
      <div className='flex flex-col items-center gap-5'>
        <div className='flex flex-col items-center gap-5 w-[281px]'>
          <button
            type='button'
            onClick={() => handleAction()}
            className='flex items-center justify-center gap-1 rounded-[3px] bg-button-solid-main-v2 px-3 h-6 cursor-pointer hover:opacity-90 transition-colors'
          >
            <AiFullIcon size={14} className='shrink-0 text-white-clear-100-v2' />
            <span className='text-[12px] font-semibold leading-[18px] text-white-clear-100-v2 whitespace-nowrap'>
              {hasTemplates ? <Trans>Start describing</Trans> : <Trans>Try Now</Trans>}
            </span>
          </button>
          <div className='w-full h-px bg-black-clear-6-v2' />
        </div>
        <div className='flex flex-col items-center gap-3'>
          <StylePresetButton
            label={<Trans>Concise Results</Trans>}
            onClick={() =>
              handleAction(
                'Show concise updates focused on key results and outcomes. Highlight what changed and what matters.',
              )
            }
          />
          <StylePresetButton
            label={<Trans>Step-by-step Progress</Trans>}
            onClick={() =>
              handleAction(
                'Show step-by-step progress with key actions and intermediate results so I can follow the full process.',
              )
            }
          />
          <StylePresetButton
            label={<Trans>Structured Report</Trans>}
            onClick={() =>
              handleAction(
                'Present updates as a structured report with progress, key decisions, risks, and next steps.',
              )
            }
          />
        </div>
      </div>
    </div>
  );
});

function StylePresetButton({ label, onClick }: { label: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='flex items-center justify-center gap-1 rounded-full bg-black-clear-6-v2 px-3 h-6 cursor-pointer hover:bg-black-clear-10-v2 transition-colors'
    >
      <span className='text-[12px] leading-[18px] text-black-clear-65-v2 whitespace-nowrap'>
        {label}
      </span>
      <ArrowRightIcon size={12} className='text-black-clear-65-v2' />
    </button>
  );
}
