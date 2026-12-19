import type { AgentWorkingTreeData, AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import React, { useEffect, useRef } from 'react';
import { telemetry } from '@/utils/telemetry';
import { useOpenInBrowserPreview } from './useOpenInBrowserPreview';
type DesktopOpenInBrowserToolCall = AgentWorkingTreeToolCallMessage<'open_in_browser'>;
const autoOpenedDesktopToolIds = new Set<string>();
const DesktopOpenInBrowserAutoOpen: React.FC<{
  tool: DesktopOpenInBrowserToolCall;
}> = ({ tool }) => {
  const { url, isError, openPreview } = useOpenInBrowserPreview(tool);
  const hasAutoOpenedRef = useRef(false);

  useEffect(() => {
    if (hasAutoOpenedRef.current) return;
    if (tool.toolStatus !== 'calling' || !url || isError || !tool.id) return;
    if (autoOpenedDesktopToolIds.has(tool.id)) {
      hasAutoOpenedRef.current = true;
      return;
    }
    autoOpenedDesktopToolIds.add(tool.id);
    hasAutoOpenedRef.current = true;
    telemetry.info('open_in_browser_auto_open', {
      phase: 'renderer_auto_open',
      tool_call_id: tool.id,
      url,
    });
    openPreview(url);
  }, [isError, openPreview, tool.id, tool.toolStatus, url]);

  return null;
};

function collectTools(tree: AgentWorkingTreeData, tools: DesktopOpenInBrowserToolCall[] = []): DesktopOpenInBrowserToolCall[] {
  for (const message of tree.messages) {
    if (message.type !== 'toolCall') continue;
    if (message.toolName === 'open_in_browser') tools.push(message as DesktopOpenInBrowserToolCall);
    if (message.childTree) collectTools(message.childTree, tools);
  }
  return tools;
}
export const OpenInBrowserAutoOpenController: React.FC<{ tree: AgentWorkingTreeData }> = ({ tree }) => (
  <>{collectTools(tree).map(tool => <DesktopOpenInBrowserAutoOpen key={tool.id} tool={tool} />)}</>
);
