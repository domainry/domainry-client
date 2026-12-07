import type {
  ApprovalRequest,
  CodingAgentAuthentication,
  DeliveryEvidence,
  DeliveryEvidenceRequest,
  ResolveApprovalCommand,
  ResolveApprovalResult,
  ResolveCodingAgentAuthenticationRequest,
  Run,
  SessionId,
  WorkspaceEvent,
  WorkspaceEventBatch,
  WorkspaceDiff,
  WorkspaceDirectoryListing,
  WorkspaceFileContent,
  WorkspaceGitStatus,
  WorkspaceId,
  WorkspacePullRequestStatus,
  WorkspaceServiceLog,
  WorkspaceTerminalCommand,
  WorkspaceTerminalResult,
} from '@domainry/code-protocol';

export type Unsubscribe = () => void;

export interface RuntimeTransport {
  listEvents(workspaceId: WorkspaceId, afterSequence: number, limit: number): Promise<WorkspaceEventBatch>;
  subscribeEvents(
    workspaceId: WorkspaceId,
    afterSequence: number,
    onEvent: (event: WorkspaceEvent) => void,
    onDisconnect: (error: unknown) => void,
  ): Unsubscribe;
  resolveApproval(
    workspaceId: WorkspaceId,
    command: ResolveApprovalCommand,
  ): Promise<ResolveApprovalResult>;
  codingAgentAuthentication(workspaceId: WorkspaceId): Promise<CodingAgentAuthentication>;
  resolveCodingAgentAuthentication(
    workspaceId: WorkspaceId,
    request: ResolveCodingAgentAuthenticationRequest,
  ): Promise<CodingAgentAuthentication>;
  deliveryEvidence(request: DeliveryEvidenceRequest): Promise<DeliveryEvidence>;
  listFiles(workspaceId: WorkspaceId, path: string): Promise<WorkspaceDirectoryListing>;
  readFile(workspaceId: WorkspaceId, path: string): Promise<WorkspaceFileContent>;
  diff(workspaceId: WorkspaceId): Promise<WorkspaceDiff>;
  gitStatus(workspaceId: WorkspaceId): Promise<WorkspaceGitStatus>;
  pullRequest(workspaceId: WorkspaceId): Promise<WorkspacePullRequestStatus>;
  serviceLog(workspaceId: WorkspaceId): Promise<WorkspaceServiceLog>;
  runTerminal(
    workspaceId: WorkspaceId,
    command: WorkspaceTerminalCommand,
  ): Promise<WorkspaceTerminalResult>;
}

export interface ClientStateStorage {
  readNumber(key: string): Promise<number | null>;
  writeNumber(key: string, value: number): Promise<void>;
}

export interface NotificationPort {
  approvalRequested(request: ApprovalRequest): Promise<void>;
  runFinished(run: Run): Promise<void>;
}

export interface AgentSessionAdapter {
  listSessions(workspaceId: WorkspaceId): Promise<readonly AgentSessionSummary[]>;
  startSession(workspaceId: WorkspaceId): Promise<SessionId>;
  prompt(sessionId: SessionId, input: unknown): Promise<void>;
  steer(sessionId: SessionId, runId: string, input: unknown): Promise<void>;
  stop(sessionId: SessionId, runId: string): Promise<void>;
}

export interface AgentSessionSummary {
  sessionId: SessionId;
  title: string;
  updatedAt: string | null;
}

export interface Artifact {
  artifactId: string;
  kind: string;
  title: string;
  mediaType: string;
  payload: unknown;
}

export interface CapabilityAction {
  capability: string;
  label: string;
  route: string;
}

export interface RoleModule {
  role: string;
  navigation(capabilities: ReadonlySet<string>): readonly CapabilityAction[];
  createSessionAdapter(workspaceId: WorkspaceId): AgentSessionAdapter;
}
