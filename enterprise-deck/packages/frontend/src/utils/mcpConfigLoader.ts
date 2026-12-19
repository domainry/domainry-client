import type { MCPConfig } from '@/types/localSettings';
import { FileOpResult } from '@verdent/shared';
import { ipcService } from '../services/IPCService';

/**
 * Load MCP configuration from the file system
 * @returns MCPConfig object, empty config if file doesn't exist or parse error
 */
export async function loadMCPConfig(): Promise<MCPConfig> {
  try {
    const result: FileOpResult = await ipcService.file.readVerdentFile('mcp.json');

    if (result.success && result.data) {
      // Parse the JSON content, handle empty file case
      return JSON.parse(result.data || '{}') as MCPConfig;
    }

    // File doesn't exist or read failed, return empty config
    return { mcpServers: {} };
  } catch (error) {
    // Parse error or other issues, return empty config
    console.error('Failed to load MCP config:', error);
    return { mcpServers: {} };
  }
}

/**
 * Get enabled servers from MCP config
 * @param config MCPConfig object
 * @returns Array of enabled server names
 */
export function getEnabledServers(config: MCPConfig): string[] {
  if (!config.mcpServers) return [];

  return Object.entries(config.mcpServers)
    .filter(([_, serverConfig]) => serverConfig.enabled !== false)
    .map(([name, _]) => name);
}

/**
 * Parse enabled servers into a Set
 * @param config MCPConfig object
 * @returns Set of enabled server names
 */
export function getEnabledServersSet(config: MCPConfig): Set<string> {
  return new Set(getEnabledServers(config));
}
