export type ToolSearchScope = 'plugin' | 'mcp' | 'all';
export type DynamicToolSource = 'plugin' | 'mcp' | 'unknown';

export interface DynamicToolCatalogItem {
  toolkitSlug: string;
  displayName: string;
}

export interface DynamicToolInvokePresentation<
  TPlugin extends DynamicToolCatalogItem = DynamicToolCatalogItem,
> {
  source: DynamicToolSource;
  label: string;
  plugin: TPlugin | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeToolNameSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
}

function humanizeToolName(value: string): string {
  const words = value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!words) return '';
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

export function getToolSearchScope(input: unknown): ToolSearchScope {
  if (!isRecord(input) || !Array.isArray(input.sources) || input.sources.length !== 1) {
    return 'all';
  }
  const [source] = input.sources;
  if (source === 'composio') return 'plugin';
  if (source === 'mcp') return 'mcp';
  return 'all';
}

export function readToolInvokeTarget(input: unknown): string | null {
  if (!isRecord(input) || typeof input.tool_name !== 'string') return null;
  const target = input.tool_name.trim();
  return target || null;
}

export function isDynamicToolInvokeName(toolName: string): boolean {
  return toolName === 'tool_invoke' || toolName.startsWith('composio_');
}

export function getToolInvokePresentation<TPlugin extends DynamicToolCatalogItem>(
  toolName: string,
  catalog: readonly TPlugin[],
): DynamicToolInvokePresentation<TPlugin> {
  if (toolName.startsWith('mcp_')) {
    const label = humanizeToolName(toolName.slice('mcp_'.length));
    return {
      source: 'mcp',
      label: label || toolName,
      plugin: null,
    };
  }

  if (!toolName.startsWith('composio_')) {
    return {
      source: 'unknown',
      label: toolName,
      plugin: null,
    };
  }

  const target = toolName.slice('composio_'.length);
  const plugin = catalog
    .map(item => ({
      item,
      normalizedSlug: normalizeToolNameSegment(item.toolkitSlug),
    }))
    .filter(({ normalizedSlug }) => {
      return normalizedSlug && (target === normalizedSlug || target.startsWith(`${normalizedSlug}_`));
    })
    .sort((left, right) => right.normalizedSlug.length - left.normalizedSlug.length)[0];

  if (!plugin) {
    return {
      source: 'plugin',
      label: humanizeToolName(target) || toolName,
      plugin: null,
    };
  }

  let action = target.slice(plugin.normalizedSlug.length).replace(/^_+/, '');
  if (action.startsWith(`${plugin.normalizedSlug}_`)) {
    action = action.slice(plugin.normalizedSlug.length + 1);
  }
  const actionLabel = humanizeToolName(action);
  return {
    source: 'plugin',
    label: actionLabel
      ? `${plugin.item.displayName} · ${actionLabel}`
      : plugin.item.displayName,
    plugin: plugin.item,
  };
}
