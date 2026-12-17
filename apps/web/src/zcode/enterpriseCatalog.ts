export type EnterprisePlugin = {
  key: string;
  name: string;
  description: string;
  kind: string;
  version: string;
  digest?: string;
  installed?: boolean;
  update?: boolean;
  tools?: string[];
};

export function approvedPlugins(data: unknown, tenant: string): EnterprisePlugin[] {
  const invalid = '企业插件目录响应无效';
  if (!data || typeof data !== 'object' || !('items' in data)) throw new Error(invalid);
  if (data.items === null && 'total' in data && data.total === 0) return [];
  if (!Array.isArray(data.items)) throw new Error(invalid);
  const keys = new Set<string>();
  return data.items.map(row => {
    if (!row || row.tenant_id !== tenant || row.status !== 'approved' ||
        typeof row.plugin_key !== 'string' || !row.plugin_key || keys.has(row.plugin_key) ||
        typeof row.name !== 'string' || !row.name || typeof row.kind !== 'string') throw new Error(invalid);
    keys.add(row.plugin_key);
    return {
      ...(typeof row.package_sha256 === 'string' && /^[a-f0-9]{64}$/.test(row.package_sha256) && ['skill','mcp'].includes(row.kind) && {
        digest: row.package_sha256, installed: row.installed === true, update: row.update_available === true,
        tools: Array.isArray(row.installed_tools) ? row.installed_tools.filter((t: unknown) => typeof t === 'string') : [],
      }),
      key: row.plugin_key, name: row.name, kind: row.kind,
      version: typeof row.active_version === 'string' ? row.active_version : '',
      description: typeof row.description === 'string' ? row.description : '',
    };
  });
}

export const clients = { codex: 'Codex', claude: 'Claude Code', antigravity: 'Antigravity', verdent: 'Verdent' };
export type ClientReport = { client: keyof typeof clients; available: boolean; installed: Record<string, string>; failed: boolean };

export function clientReports(data: unknown): ClientReport[] {
  const invalid = new Error('无法核实容器安装状态');
  if (!data || typeof data !== 'object' || !('clients' in data) || !Array.isArray(data.clients)) throw invalid;
  const seen = new Set<string>();
  const reports = data.clients.map(c => {
    if (!c || typeof c.client !== 'string' || !Object.hasOwn(clients, c.client) || seen.has(c.client) ||
      typeof c.available !== 'boolean' || typeof c.failed !== 'boolean' || !c.installed || typeof c.installed !== 'object' ||
      Array.isArray(c.installed) || Object.values(c.installed).some(d => typeof d !== 'string' || !/^[a-f0-9]{64}$/.test(d))) throw invalid;
    seen.add(c.client);
    return c;
  });
  if (seen.size !== Object.keys(clients).length) throw invalid;
  return reports;
}

export function clientStatus(item: EnterprisePlugin, report: ClientReport) {
  if (!report.available) return '未接入';
  if (!item.digest) return '无安装包';
  const version = Object.hasOwn(report.installed, item.key) && report.installed[item.key];
  if (!version) return '未安装';
  return version === item.digest ? '已安装' : '待更新';
}

export function installState(item: EnterprisePlugin, reports: ClientReport[]) {
  const active = reports.filter(c => c.available);
  const states = active.map(c => clientStatus(item, c));
  const current = states.filter(s => s === '已安装').length;
  const update = states.includes('待更新');
  return {
    current, update, count: active.length,
    complete: current > 0 && current === active.length,
    mine: current > 0 || update,
  };
}

export function toolResult(result: string): string {
  try {
    const data = JSON.parse(result);
    if (Array.isArray(data?.content) && data.content.length && data.content.every((part: {type?: string; text?: string}) => part?.type === 'text' && typeof part.text === 'string')) {
      return data.content.map((part: {text: string}) => part.text).join('\n');
    }
    return JSON.stringify(data, null, 2);
  } catch {
    return result;
  }
}
