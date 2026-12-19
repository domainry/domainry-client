import { AheadIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';

import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { ChatboxData } from '@/components/Chatbox/ChatboxData';
import { ensureSkillInstalled } from '@/utils/ensureSkillInstalled';
import { logNextActionClick, logNextActionDisplay } from '../../../logNextAction';
import type { ToolPropsForName } from '../../hooks/helpers';

export enum UserConfirmationOptionId {
  EnterMultiPlan = 'enter_multi_plan',
  InstallSkill = 'install_skill',
  StartNewTask = 'start_new_task',
  Skip = 'skip',
}

const ACTION_TYPE = 'submit_user_confirmation';
const SKIP_AUTO_COUNTDOWN_SECONDS = 8;

interface ConfirmationOption {
  id: string;
  label: string;
  description?: string;
  args?: Record<string, unknown>;
}

const AskUserConfirmationTool: React.FC<ToolPropsForName<'ask_user_confirmation'>> = observer(
  ({ tool }) => {
    const context = useContext(ChatMessageContext);
    const session = context?.session;
    const workspace = context?.workspace;
    const project = context?.project;
    const turn = useChatTurnItem();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [countdown, setCountdown] = useState(SKIP_AUTO_COUNTDOWN_SECONDS);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const hasAutoSkippedRef = useRef(false);

    const toolInput = tool.toolInput;
    const options = (toolInput?.options as ConfirmationOption[] | undefined) ?? [];
    const isPending = tool.userPendingStatus === 'pending';
    const isLastTurn = session?.lastTurn === turn;
    const skipOption = options.find(o => o.id === UserConfirmationOptionId.Skip);

    const hasLoggedDisplay = useRef(false);
    useEffect(() => {
      if (options.length > 0 && isLastTurn && !hasLoggedDisplay.current) {
        hasLoggedDisplay.current = true;
        const actionTypes = toolInput?.action_type ?? ['unknown'];
        logNextActionDisplay(
          { session, project, workspace },
          options.map(o => o.id),
          actionTypes,
          'pre_turn',
        );
      }
    }, [options.length, isLastTurn, session, workspace, toolInput?.action_type]);

    const handleOptionClick = useCallback(
      async (option: ConfirmationOption, isAutoSkip = false) => {
        if (!session || isSubmitting) return;
        setIsSubmitting(true);
        try {
          logNextActionClick(
            { session, project, workspace },
            'ask_user_confirmation',
            isAutoSkip ? `${option.id}_auto` : option.id,
            'pre_turn',
          );
          switch (option.id) {
            case UserConfirmationOptionId.EnterMultiPlan: {
              const chatboxData = new ChatboxData();
              chatboxData.selectAutoModel('performance');
              chatboxData.selectModelTier('prime');
              chatboxData.setMode('plan');
              await session.sendControlMessage(
                ACTION_TYPE,
                tool.id,
                { confirm_type: option.id, option_id: option.id },
                chatboxData,
              );
              break;
            }
            case UserConfirmationOptionId.InstallSkill: {
              if (project) {
                const skillName = (option.args?.skill_name as string) ?? '';
                if (skillName) {
                  await ensureSkillInstalled(
                    skillName,
                    { workspacePath: workspace?.path },
                    project.transport,
                  );
                }
              }
              await session.sendControlMessage(ACTION_TYPE, tool.id, {
                confirm_type: option.id,
                option_id: option.id,
              });
              break;
            }
            case UserConfirmationOptionId.StartNewTask: {
              await session.sendControlMessage(ACTION_TYPE, tool.id, {
                confirm_type: option.id,
                option_id: option.id,
              });
              if (workspace) {
                await session.stop('ask_user_confirmation_start_new_task', 'start_new_task');
                workspace.deselectSession();
              }
              break;
            }
            case UserConfirmationOptionId.Skip: {
              await session.sendControlMessage(ACTION_TYPE, tool.id, {
                confirm_type: option.id,
                option_id: option.id,
              });
              break;
            }
            default: {
              await session.sendControlMessage(ACTION_TYPE, tool.id, {
                confirm_type: option.id,
                option_id: option.id,
              });
              break;
            }
          }
        } catch (error) {
          console.error('Failed to send user confirmation:', error);
        } finally {
          setIsSubmitting(false);
        }
      },
      [session, isSubmitting, tool.id, project, workspace],
    );

    useEffect(() => {
      if (!isPending || !isLastTurn || !skipOption) return;

      timerRef.current = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            if (!hasAutoSkippedRef.current) {
              hasAutoSkippedRef.current = true;
              handleOptionClick(skipOption, true);
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
      };
    }, [isPending, isLastTurn, skipOption, handleOptionClick]);

    if (!options?.length) return null;
    if (!isLastTurn) return null;

    return (
      <div style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
        {toolInput?.title && (
          <p className='text-[11px] leading-4 text-default-800 mb-1.5'>{toolInput.title}</p>
        )}
        <div className='flex flex-col items-start gap-2'>
          {options.map(option => {
            const isSkip = option.id === UserConfirmationOptionId.Skip;
            return (
              <button
                key={option.id}
                type='button'
                disabled={!isPending || isSubmitting}
                className='flex cursor-pointer items-center gap-[10px] rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-[10px] py-1 text-[13px] leading-5 text-black-clear-85-v2 transition-colors hover:bg-background-feed-AI-background-hover-v2 disabled:cursor-not-allowed disabled:opacity-45'
                onClick={() => handleOptionClick(option)}
              >
                <span>
                  {option.label}
                  {option.id === UserConfirmationOptionId.InstallSkill && option.args?.skill_name
                    ? ` (${option.args.skill_name})`
                    : ''}
                  {isSkip && isPending && countdown > 0 ? ` (${countdown}s)` : ''}
                </span>
                <AheadIcon size={12} className='flex-shrink-0 opacity-45' />
              </button>
            );
          })}
        </div>
      </div>
    );
  },
);

export default AskUserConfirmationTool;
