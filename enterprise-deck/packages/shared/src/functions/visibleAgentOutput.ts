import type { AgentUpstreamMessage } from '../types/index.js';

/**
 * Returns whether an upstream message creates user-visible agent output.
 * Keep this shared by the backend forwarding boundary and Renderer ACK logic.
 */
export function isVisibleAgentOutput(message: AgentUpstreamMessage): boolean {
  if (message.type === 'stream_text' || message.type === 'complete_text') {
    return Boolean(message.body.text);
  }
  if (message.type === 'tool_view') {
    return Boolean(message.body.tool_body.content);
  }
  return message.type === 'tool_use';
}
