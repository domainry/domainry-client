import { t } from '@lingui/core/macro';
import { SessBrowserIcon } from '@verdent/design/icons';
import React from 'react';
import { useAgentWorkingTreeContext } from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { getSimplifiedToolActionText } from '@/utils/tools';
import type { BaseToolProps } from '../../hooks/helpers';
import DefaultTool from '../default/DefaultTool';
import {
  getBrowserPageContext,
  getBrowserToolPresentation,
} from './browserToolPresentation';

const BrowserTool: React.FC<BaseToolProps> = React.memo(({ tool }) => {
  const { tree: currentTree } = useAgentWorkingTreeContext();
  const turn = useChatTurnItem();
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const input = tool.toolInput as Record<string, unknown> | null;
  const messages = currentTree?.messages ?? turn?.agentWorkingTree?.messages ?? [];
  const pageContext = getBrowserPageContext(messages, input?.tab_id);
  const presentation = getBrowserToolPresentation(
    tool.toolName,
    input,
    tool.toolResult,
    pageContext,
  );

  const label = isLoading
    ? getSimplifiedToolActionText(tool.toolName, input ?? undefined)
    : isError
      ? t`Browser action failed`
      : presentation.label;

  const resultText =
    isError && typeof tool.toolResult === 'string'
      ? tool.toolResult.replace(/^Error:\s*/i, '').trim()
      : (presentation.detail ?? `${presentation.label}.`);

  return (
    <DefaultTool
      tool={tool}
      icon={<SessBrowserIcon size={16} className='text-black-clear-45-v2' />}
      renderLabel={() => label}
      hideParameters
      hideResultLabel
      disableExpansion={isLoading}
      renderResult={() => (
        <div className='whitespace-pre-wrap break-words text-[13px] leading-5 text-black-clear-85-v2'>
          {resultText}
        </div>
      )}
    />
  );
});

export default BrowserTool;
