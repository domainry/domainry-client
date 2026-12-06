import type { WorkspaceId } from '@domainry/code-protocol';
import type {
  AgentSessionAdapter,
  CapabilityAction,
  RoleModule,
} from '@domainry/client-core';

export type EngineerSessionAdapterFactory = (workspaceId: WorkspaceId) => AgentSessionAdapter;

const engineerNavigation: readonly CapabilityAction[] = [
  { capability: 'code.workspaces.manage', label: 'Workspaces', route: '/engineer/workspaces' },
  { capability: 'code.sessions.list', label: 'Sessions', route: '/engineer/sessions' },
  { capability: 'code.agent.prompt', label: 'Agent', route: '/engineer/agent' },
  { capability: 'code.connections.get', label: 'Files', route: '/engineer/files' },
  { capability: 'code.connections.get', label: 'Diff', route: '/engineer/diff' },
];

export class EngineerRoleModule implements RoleModule {
  readonly role = 'engineer';

  constructor(private readonly adapters: EngineerSessionAdapterFactory) {}

  navigation(capabilities: ReadonlySet<string>): readonly CapabilityAction[] {
    return engineerNavigation.filter(item => capabilities.has(item.capability));
  }

  createSessionAdapter(workspaceId: WorkspaceId): AgentSessionAdapter {
    return this.adapters(workspaceId);
  }
}
