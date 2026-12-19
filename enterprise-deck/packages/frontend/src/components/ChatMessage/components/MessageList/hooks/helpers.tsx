import { ConversationMessageData } from '@verdent/main/types';
import type {
  AgentToolResultContent,
  AgentWorkingTreeToolCallMessage,
  ToolUseName,
} from '@verdent/shared';

export const TOOL_RESULTS_SYMBOL = Symbol('tool_results');

export type MessageWithToolResults = ConversationMessageData & {
  [TOOL_RESULTS_SYMBOL]?: Map<string, AgentToolResultContent>;
};

export interface BaseToolProps {
  tool: AgentWorkingTreeToolCallMessage;
}

export interface ToolWrapperProps {
  tool: AgentWorkingTreeToolCallMessage;
}

export type ToolPropsForName<T extends ToolUseName> = {
  tool: AgentWorkingTreeToolCallMessage<T>;
};
