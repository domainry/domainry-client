import type { AgentWorkingTreeData } from '@verdent/shared';
import { createContext, useContext } from 'react';

export const AGENT_WORKING_TREE_SCENES = {
  CHAT_FLOW: 'chatFlow',
  SUBAGENT: 'subagent',
  CODE_REVIEW: 'codeReview',
  EDITOR_PANE: 'editorPane',
} as const;

export type AgentWorkingTreeScene =
  | (typeof AGENT_WORKING_TREE_SCENES)[keyof typeof AGENT_WORKING_TREE_SCENES]
  | '';

export interface AgentWorkingTreeContextValue {
  scene: AgentWorkingTreeScene;
  tree: AgentWorkingTreeData | null;
}

export const AgentWorkingTreeContext = createContext<AgentWorkingTreeContextValue>({
  scene: '',
  tree: null,
});

export const useAgentWorkingTreeContext = () => {
  const context = useContext(AgentWorkingTreeContext);
  return context;
};

export const useAgentWorkingTreeScene = () => {
  const { scene } = useContext(AgentWorkingTreeContext);
  return { scene };
};
