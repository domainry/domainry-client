import type {
  ApprovalRequest,
  CodingAgentAuthentication,
  ResolveApprovalCommand,
  ResolveApprovalResult,
  ResolveCodingAgentAuthenticationRequest,
  Run,
  RunId,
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
} from '@praxis/protocol';

export type Unsubscribe = () => void;

export interface ExecutionEvidenceRequest {
  workspaceId: WorkspaceId;
  sessionId: SessionId;
  expectedRunId: RunId;
}

export interface ExecutionRepositoryFact {
  branch?: string;
  head?: string;
  clean: boolean;
  observedChangeCount: number;
}

export interface ExecutionPullRequestFact {
  number: number;
  title: string;
  state: string;
  url: string;
  isDraft: boolean;
  headRefName: string;
  baseRefName: string;
}

export interface ExecutionPullRequestObservation {
  provider: string;
  pullRequest?: ExecutionPullRequestFact;
}

export interface ExecutionEvidence {
  contractVersion: 'praxis-code-execution-evidence-v1';
  workspaceId: WorkspaceId;
  sessionId: SessionId;
  runId: RunId;
  runStatus: 'completed' | 'failed' | 'cancelled';
  observedAt: number;
  repository: ExecutionRepositoryFact;
  pullRequest: ExecutionPullRequestObservation;
}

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
  setCodingAgentAuthenticationMethod(
    workspaceId: WorkspaceId,
    method: 'chat-gpt' | 'chat-gpt-device-code',
  ): Promise<CodingAgentAuthentication>;
  resolveCodingAgentAuthentication(
    workspaceId: WorkspaceId,
    request: ResolveCodingAgentAuthenticationRequest,
  ): Promise<CodingAgentAuthentication>;
  executionEvidence(request: ExecutionEvidenceRequest): Promise<ExecutionEvidence>;
  listFiles(workspaceId: WorkspaceId, path: string): Promise<WorkspaceDirectoryListing>;
  readFile(workspaceId: WorkspaceId, path: string): Promise<WorkspaceFileContent>;
  diff(workspaceId: WorkspaceId): Promise<WorkspaceDiff>;
  gitStatus(workspaceId: WorkspaceId): Promise<WorkspaceGitStatus | null>;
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
  projectId?: string;
  directory?: string;
  history?: { sequence: number; lastSequence: number; runId: string };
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
