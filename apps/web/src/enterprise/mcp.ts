type Config = {
  mcpServers: Record<string, { enabled?: boolean; command?: string; url?: string; args?: string[] }>;
};
type Status = Record<string, unknown>;
export class DeckMcp {
  private pending = new Map<string, Promise<Status>>();
  private cache = new Map<string, unknown>();
  constructor(
    private request: <T>(body: object) => Promise<T>,
    private changed: () => void,
    private confirm: (details: string) => boolean | Promise<boolean>,
  ) {}
  private read() {
    return this.request<Config>({ action: 'read' });
  }
  async invoke(channel: string, args: any[]) {
    switch (channel) {
      case 'file:readVerdentFile':
        return { success: true, data: JSON.stringify(await this.read()) };
      case 'file:writeVerdentFile': {
        try {
          const config: Config = JSON.parse(args[1]);
          const previous = await this.read();
          const changed = Object.entries(config.mcpServers).filter(
            ([name, s]) =>
              s.enabled !== false && JSON.stringify(previous.mcpServers[name]) !== JSON.stringify(s),
          );
          if (
            changed.length &&
            !(await this.confirm(
              changed
                .map(([name, s]) => name + ' — ' + (s.url ?? JSON.stringify([s.command, ...(s.args ?? [])])))
                .join('\n'),
            ))
          )
            throw Error('已取消启用 MCP');
          await this.request({ action: 'write', config });
          this.cache.clear();
          this.pending.clear();
          return { success: true };
        } finally {
          this.changed();
        }
      }
      case 'mcp:getAuthStates':
        return {};
      case 'mcp:getProbingServerNames':
        return [...this.pending.keys()];
      case 'mcp:checkStatus':
      case 'mcp:refreshStatus': {
        const config = await this.read();
        const names = Object.keys(config.mcpServers).filter(
          (name) => config.mcpServers[name]?.enabled !== false && (!args[0] || args[0].includes(name)),
        );
        const missing = names.filter(
          (name) => !this.pending.has(name) && (channel === 'mcp:refreshStatus' || !this.cache.has(name)),
        );
        if (missing.length) {
          const job = this.request<Status>({ action: 'probe', names: missing })
            .then((result) => {
              for (const name of missing)
                if (this.pending.get(name) === job && result[name]) this.cache.set(name, result[name]);
              return result;
            })
            .finally(() => {
              for (const name of missing) if (this.pending.get(name) === job) this.pending.delete(name);
            });
          for (const name of missing) this.pending.set(name, job);
        }
        await Promise.all(names.map((name) => this.pending.get(name)));
        return Object.fromEntries(
          names.filter((name) => this.cache.has(name)).map((name) => [name, this.cache.get(name)]),
        );
      }
      default:
        throw Error('本机暂不支持 ' + channel);
    }
  }
}
