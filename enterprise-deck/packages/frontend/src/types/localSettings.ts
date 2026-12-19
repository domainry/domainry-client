// Enterprise Deck runs against the local Code service, without an Electron main process.
export type { AppConfig } from '../../../core/src/types/config';
export type { MCPAuthState } from '../../../shared/src/types/mcpAuth';

export interface MCPServer {
  type?: 'stdio' | 'http' | 'streamable-http';
  command?: string;
  args?: string[];
  url?: string;
  enabled?: boolean;
}

export interface MCPConfig {
  mcpServers?: Record<string, MCPServer>;
}

export interface MCPCheckItem {
  status: 'success' | 'failed';
  summary: { loaded_tools: number; total_tools: number };
  tools: Record<string, {
    name: string;
    description?: string | null;
    parameters?: Record<string, unknown> | null;
    disabled: boolean;
  }>;
  error?: { cause: string; solution?: string };
}

export type SubagentColor =
  | 'dark-green'
  | 'light-green'
  | 'red-orange'
  | 'amber'
  | 'cyan'
  | 'blue'
  | 'pink'
  | 'purple'
  | 'verdent';

export interface SubagentData {
  id: string;
  name: string;
  description: string;
  prompt: string;
  model?: string;
  agentType?: string;
  isInner?: boolean;
  color?: SubagentColor;
}
