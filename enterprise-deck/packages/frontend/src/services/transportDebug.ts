import debug from 'debug';
import { ipcService } from './IPCService';

type TransportNamespace = 'file' | 'git' | 'gitRepo' | 'lsp' | 'sessions';
type TransportLike = Partial<Record<TransportNamespace, unknown>>;

const log = debug('verdent:transport-trace');

function hasNamespace(value: unknown): boolean {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

export function describeTransport(transport: TransportLike | undefined) {
  return {
    type: typeof transport,
    isIpcService: transport === ipcService,
    hasFile: hasNamespace(transport?.file),
    hasGit: hasNamespace(transport?.git),
    hasGitRepo: hasNamespace(transport?.gitRepo),
    hasLsp: hasNamespace(transport?.lsp),
    hasSessions: hasNamespace(transport?.sessions),
    fileType: typeof transport?.file,
    gitType: typeof transport?.git,
    gitRepoType: typeof transport?.gitRepo,
    lspType: typeof transport?.lsp,
    sessionsType: typeof transport?.sessions,
  };
}

export function logTransportTrace(
  scope: string,
  details: Record<string, unknown> & { transport?: TransportLike },
): void {
  const { transport, ...rest } = details;
  const currentTransport =
    typeof rest.currentTransport === 'object' || typeof rest.currentTransport === 'function'
      ? describeTransport(rest.currentTransport as TransportLike)
      : undefined;
  log('%s %O', scope, {
    ...rest,
    ...(currentTransport ? { currentTransport } : {}),
    transport: describeTransport(transport),
  });
}
