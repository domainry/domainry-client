import type { ConversationContentBlock } from '@praxis/protocol';
import { previewRef, workspaceAttachments } from './workspaceAttachments.js';
import { workspaceAutomations } from './workspaceAutomations.js';
import type { IZCodeAgentService } from "@zcode/services";
import {
  V4_WIRE_PROTOCOL_VERSION,
  type CommandAck,
  type AttachmentRef,
  type CommandEnvelope,
  type ConversationDelta,
  type ConversationSnapshot,
  type ConversationTopicWireCandidate,
  type SessionsIndexSnapshot,
  type SessionsIndexTopicWireCandidate,
} from "@zcode/shared/zcode-protocol-v4";
import {
  DEFAULT_GOOSE_MODEL,
  DEFAULT_GOOSE_THINKING_EFFORT,
  GooseAcpRuntime, workspaceIdFromPath,
  displayTaskTitle,
  PromptFailure,
  type PromptCompletion,
  type PromptTiming,
  type GooseAcpEvent,
  type LoadSessionResponse,
  type SessionConfigOption,
  type SessionNotification,
} from "./praxisAcpRuntime.js";

type ConversationRow = ConversationSnapshot["rows"]["window"][number];
type ToolCallRow = Extract<ConversationRow, { kind: "toolCall" }>;
type NewConversationRow<Row = ConversationRow> = Row extends ConversationRow
  ? Omit<Row, "rowId">
  : never;

interface ProjectionSession {
  createdAt: number;
  loaded: boolean;
  nextRowId: number;
  snapshot: ConversationSnapshot;
  title: string;
  updatedAt: number;
  workspacePath?: string;
  activeTurnId: string | null;
  resumedRunId?: string;
  queueScope?: string;
  turnDone?: Promise<"succeeded" | "failed" | "stopped">;
  interrupting?: boolean;
  switchingModel?: boolean;
  loadingHistory: boolean;
  userRows: Map<string, number>;
  assistantRows: Map<string, number>;
  reasoningRows: Map<string, number>;
  toolRows: Map<string, number>;
}

interface GooseModelSelection {
  modelId: string;
  options?: { reasoningLevel?: string };
  providerId: string;
}

interface Subscription {
  id: string;
  ordinal: number;
  deliveredSeq?: number;
  sessionId?: string;
  workspacePath?: string;
}

interface EventEmitter<T> {
  event(listener: (value: T) => void): { dispose(): void };
  fire(value: T): void;
}

const allowed = { allowed: true } as const;
const managedModel = "工作区未确认模型或推理强度，请检查可用模型和任务状态";
const unsupported = (reasonCode: string) => ({
  allowed: false as const,
  reasonCode,
});

function createEmitter<T>(): EventEmitter<T> {
  const listeners = new Set<(value: T) => void>();
  return {
    event(listener) {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
    fire(value) {
      for (const listener of listeners) listener(value);
    },
  };
}

function createSnapshot(
  sessionId: string,
  phase: "draft" | "completedSuccess",
): ConversationSnapshot {
  const canSend = phase !== "draft" ? allowed : allowed;
  return {
    protocolVersion: 1,
    sessionId,
    logEpoch: crypto.randomUUID(),
    seq: 0,
    revision: 0,
    control: {
      phase,
      sessionEnded: false,
      canStop: false,
      stopState: "idle",
      stopTargetKind: "unknown",
      activeWorks: [],
      lastError: null,
      apiRetry: null,
    },
    availability: {
      fork: unsupported("goose.unsupported.fork"),
      compact: unsupported("goose.unsupported.compact"),
      switchModelConfig: unsupported(managedModel),
      setFollowupMode: unsupported("goose.unsupported.followupMode"),
      queueEdit: allowed,
      sendQueuedNow: allowed,
      pauseGoal: unsupported("goose.unsupported.goal"),
      resumeGoal: unsupported("goose.unsupported.goal"),
      rewindFiles: unsupported("goose.unsupported.rewind"),
    },
    inputRouting: { mode: canSend.allowed ? "startNow" : "reject" },
    meta: { title: "", titleSource: "default" },
    config: {
      provider: "goose",
      model: DEFAULT_GOOSE_MODEL,
      thought: DEFAULT_GOOSE_THINKING_EFFORT,
      modelSelection: {
        providerId: "goose",
        modelId: DEFAULT_GOOSE_MODEL,
        options: { reasoningLevel: DEFAULT_GOOSE_THINKING_EFFORT },
      },
      thoughtLevels: [DEFAULT_GOOSE_THINKING_EFFORT],
      followupMode: "queue",
      mode: "build",
    },
    modelTransition: null,
    usage: {
      contextWindow: null,
      cumulative: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    },
    queue: { items: [], autoDrain: true },
    pendingInteractions: [],
    pendingCommands: [],
    backgroundWorks: [],
    subagents: { revision: 0, childSessionIds: [], running: [], endedTotal: 0 },
    goal: null,
    plan: null,
    workspaceHookAdmission: null,
    rows: { window: [], totalCount: 0, firstRowId: null },
  };
}

function createProjectionSession(
  sessionId: string,
  options: {
    title?: string | null;
    updatedAt?: string | null;
    draft?: boolean;
    workspacePath?: string;
  } = {},
): ProjectionSession {
  const updatedAt = options.updatedAt
    ? Date.parse(options.updatedAt)
    : Date.now();
  const timestamp = Number.isFinite(updatedAt) ? updatedAt : Date.now();
  const snapshot = createSnapshot(
    sessionId,
    options.draft ? "draft" : "completedSuccess",
  );
  if (options.title)
    snapshot.meta = { title: options.title, titleSource: "generated" };
  return {
    createdAt: timestamp,
    loaded: options.draft === true,
    nextRowId: 1,
    snapshot,
    title: options.title ?? "",
    updatedAt: timestamp,
    workspacePath: options.workspacePath,
    activeTurnId: null,
    loadingHistory: false,
    userRows: new Map(),
    assistantRows: new Map(),
    reasoningRows: new Map(),
    toolRows: new Map(),
  };
}

function textOfContent(content: unknown): string {
  if (content && typeof content === "object" && "type" in content) {
    const block = content as { type: string; text?: unknown };
    if (block.type === "text" && typeof block.text === "string")
      return block.text;
  }
  return "";
}

function textOfToolOutput(update: {
  content?: unknown;
  rawOutput?: unknown;
}): string {
  if (Array.isArray(update.content)) {
    const chunks = update.content
      .map((item) => {
        if (!item || typeof item !== "object") return "";
        const value = item as {
          type?: string;
          content?: unknown;
          text?: unknown;
        };
        if (value.type === "content") return textOfContent(value.content);
        return typeof value.text === "string"
          ? value.text
          : JSON.stringify(value);
      })
      .filter(Boolean);
    if (chunks.length > 0) return chunks.join("\n");
  }
  if (update.rawOutput === undefined || update.rawOutput === null) return "";
  return typeof update.rawOutput === "string"
    ? update.rawOutput
    : JSON.stringify(update.rawOutput, null, 2);
}

function toolStatus(status: unknown): ToolCallRow["status"] {
  if (status === "completed") return "success";
  if (status === "failed") return "error";
  if (status === "in_progress") return "running";
  return "inputStreaming";
}

function appendRow(
  session: ProjectionSession,
  row: NewConversationRow,
): number {
  const rowId = session.nextRowId++;
  session.snapshot.rows.window.push({ ...row, rowId } as ConversationRow);
  session.snapshot.rows.totalCount = session.snapshot.rows.window.length;
  session.snapshot.rows.firstRowId =
    session.snapshot.rows.window[0]?.rowId ?? null;
  return rowId;
}

function replaceRow(
  session: ProjectionSession,
  rowId: number,
  row: ConversationRow,
): void {
  if (rowById(session, rowId)) session.snapshot.rows.window[rowId - 1] = row;
}

function rowById(
  session: ProjectionSession,
  rowId: number,
): ConversationRow | undefined {
  // This projection retains every row and resets the counter with the window.
  const row = session.snapshot.rows.window[rowId - 1];
  return row?.rowId === rowId ? row : undefined;
}

function createdAtOfNotification(notification: SessionNotification): number {
  const metadata = notification.update._meta;
  if (!metadata || typeof metadata !== "object") return Date.now();
  const goose = metadata.goose;
  if (!goose || typeof goose !== "object" || !("created" in goose))
    return Date.now();
  const created = goose.created;
  if (typeof created !== "number" || !Number.isFinite(created))
    return Date.now();
  return created < 1_000_000_000_000 ? created * 1_000 : created;
}

function selectConfigValue(
  options: readonly SessionConfigOption[] | null | undefined,
  id: string,
): string | undefined {
  const option = options?.find((candidate) => candidate.id === id);
  return option?.type === "select" ? option.currentValue : undefined;
}

function fromGooseThinkingEffort(value: string | undefined): string {
  if (value === "off") return "none";
  if (value === "max") return "xhigh";
  return value ?? DEFAULT_GOOSE_THINKING_EFFORT;
}

function permissionOptionLabel(kind: string, fallback: string): string {
  if (kind === "allow_once") return "允许一次";
  if (kind === "allow_always") return "始终允许";
  if (kind === "reject_once") return "拒绝一次";
  if (kind === "reject_always") return "始终拒绝";
  return fallback;
}

/** Projects Goose ACP v1 events into the ZCode v4 UI transport contract. */
export function createGooseAgentService(
  runtime: GooseAcpRuntime,
  workspacePath: string,
  attachments = workspaceAttachments(runtime),
): IZCodeAgentService {
  let disposed = false;
  const sessions = new Map<string, ProjectionSession>();
  const conversationSubscriptions = new Map<string, Subscription>();
  const sessionsIndexSubscriptions = new Map<string, Subscription>();
  const commandAcks = new Map<string, CommandAck>();
  const pendingInteractions = new Map<
    string,
    { sessionId: string; kind: "permission" | "elicitation" }
  >();
  const conversationFrames = createEmitter<ConversationTopicWireCandidate>();
  const sessionsIndexFrames = createEmitter<SessionsIndexTopicWireCandidate>();
  const runtimeRestarts = createEmitter<{ workspaceKey: string }>();
  const runtimeLifecycle = createEmitter<{
    workspacePath: string;
    workspaceKey: string;
    runtimeIdentity: {
      generation: number;
      identity: string;
      workspaceKey: string;
      processId: number;
    };
    state: "available" | "unavailable";
  }>();
  let sessionsIndexSeq = 0;

  const advanceRevision = (session: ProjectionSession) => {
    session.snapshot.seq += 1;
    session.snapshot.revision += 1;
  };

  const bump = (session: ProjectionSession) => {
    advanceRevision(session);
    if (!session.loadingHistory) session.updatedAt = Date.now();
  };

  const streamBatches = new Map<string, {
    fromSeq: number;
    // null marks a new row. Other offsets point at the first unreported character.
    offsets: Map<number, number | null>;
    timer: number;
  }>();

  const fireConversationSnapshot = (
    sessionId: string,
    deliveryKind: "initial" | "online" | "recovery" = "online",
    changes?: ConversationDelta[],
    targetId?: string,
  ) => {
    // A private snapshot already includes pending text. Keep the batch for other readers.
    const batch = targetId ? undefined : streamBatches.get(sessionId);
    if (batch) {
      window.clearTimeout(batch.timer);
      streamBatches.delete(sessionId);
    }
    const session = sessions.get(sessionId);
    if (!session) return;
    const { snapshot } = session;
    const deltas: ConversationDelta[] = [];
    const fromSeq = batch?.fromSeq ?? snapshot.seq - 1;
    if (batch && changes) {
      for (const [rowId, offset] of batch.offsets) {
        const row = rowById(session, rowId);
        if (!row || (row.kind !== "assistantText" && row.kind !== "reasoning")) {
          deltas.length = 0;
          break;
        }
        deltas.push(offset === null
          ? { op: "row.appended", row: { ...row } }
          : { op: "row.delta", rowId, path: "text", append: row.text.slice(offset) });
      }
    }
    if (changes && (!batch || deltas.length)) {
      deltas.push(...changes);
      if (deltas.at(-1)?.op !== "state.updated") {
        deltas.push({ op: "state.updated", patch: { revision: snapshot.revision } });
      }
    }
    for (const subscription of conversationSubscriptions.values()) {
      if (subscription.sessionId !== sessionId || (targetId && subscription.id !== targetId)) continue;
      if (batch && subscription.deliveredSeq === snapshot.seq) continue;
      subscription.ordinal += 1;
      const topic = `conversation/${sessionId}`;
      const incremental = deltas.length > 0 && subscription.deliveredSeq === fromSeq;
      const frame = {
        topic,
        subscriptionId: subscription.id,
        fromSeq: incremental ? fromSeq : 0,
        toSeq: snapshot.seq,
        sentAt: Date.now(),
        payload: incremental
          ? { kind: "deltas" as const, deltas }
          : { kind: "snapshot" as const, snapshot: structuredClone(snapshot) },
      };
      subscription.deliveredSeq = snapshot.seq;
      conversationFrames.fire({
        wireVersion: V4_WIRE_PROTOCOL_VERSION,
        kind: "complete",
        deliveryKind,
        logicalFrameId: crypto.randomUUID(),
        logicalFrameOrdinal: subscription.ordinal,
        topic,
        subscriptionId: subscription.id,
        frame,
      });
    }
  };

  const sessionsIndexSnapshot = (targetWorkspacePath: string): SessionsIndexSnapshot => ({
    protocolVersion: 1,
    workspaceId: targetWorkspacePath,
    logEpoch: `goose-index:${targetWorkspacePath}`,
    sessions: [...sessions.entries()]
      .filter(
        ([, session]) =>
          session.snapshot.control.phase !== "draft" &&
          (!session.workspacePath || session.workspacePath === targetWorkspacePath),
      )
      .map(([sessionId, session]) => ({
        sessionId,
        workspaceId: session.workspacePath ?? targetWorkspacePath,
        title: session.title,
        titleSource: session.title ? "generated" : "default",
        phase: session.snapshot.control.phase,
        sessionEnded: false,
        hasBackgroundWork: false,
        pendingInteraction:
          session.snapshot.pendingInteractions[0]?.kind === "permission"
            ? {
                interactionId:
                  session.snapshot.pendingInteractions[0].interactionId,
                kind: "permission",
                toolName:
                  session.snapshot.pendingInteractions[0].payload.kind ===
                  "permission"
                    ? session.snapshot.pendingInteractions[0].payload.toolName
                    : undefined,
              }
            : undefined,
        lastActivityAt: session.updatedAt,
        createdAt: session.createdAt,
      })),
  });

  const fireSessionsIndexSnapshot = (
    deliveryKind: "initial" | "online" | "recovery" = "online",
    target?: Subscription,
  ) => {
    if (target && !sessionsIndexSubscriptions.has(target.id)) return;
    sessionsIndexSeq += 1;
    for (const subscription of target ? [target] : sessionsIndexSubscriptions.values()) {
      subscription.ordinal += 1;
      const targetWs = subscription.workspacePath ?? workspacePath;
      const topic = `sessions-index/${targetWs}`;
      const snapshot = sessionsIndexSnapshot(targetWs);
      sessionsIndexFrames.fire({
        wireVersion: V4_WIRE_PROTOCOL_VERSION,
        kind: "complete",
        deliveryKind,
        logicalFrameId: crypto.randomUUID(),
        logicalFrameOrdinal: subscription.ordinal,
        topic,
        subscriptionId: subscription.id,
        frame: {
          topic,
          subscriptionId: subscription.id,
          fromSeq: 0,
          toSeq: sessionsIndexSeq,
          sentAt: Date.now(),
          payload: { kind: "snapshot", snapshot },
        },
      });
    }
  };

  const ensureSession = (sessionId: string) => {
    let session = sessions.get(sessionId);
    if (!session) {
      session = createProjectionSession(sessionId);
      sessions.set(sessionId, session);
    }
    return session;
  };

  const applyModelSelection = (
    session: ProjectionSession,
    selection: GooseModelSelection,
  ): void => {
    session.snapshot.config.provider = selection.providerId;
    session.snapshot.config.model = selection.modelId;
    session.snapshot.config.thought =
      selection.options?.reasoningLevel ?? DEFAULT_GOOSE_THINKING_EFFORT;
    session.snapshot.config.modelSelection = {
      providerId: selection.providerId,
      modelId: selection.modelId,
      options: {
        reasoningLevel:
          selection.options?.reasoningLevel ?? DEFAULT_GOOSE_THINKING_EFFORT,
      },
    };
  };

  const applyLoadedConfiguration = (
    session: ProjectionSession,
    response: LoadSessionResponse,
  ): void => {
    applyModelSelection(session, {
      providerId: "goose",
      modelId:
        runtime.selectedModel?.(session.snapshot.sessionId) ??
        selectConfigValue(response.configOptions, "model") ??
        DEFAULT_GOOSE_MODEL,
      options: {
        reasoningLevel: fromGooseThinkingEffort(
          selectConfigValue(response.configOptions, "thinking_effort"),
        ),
      },
    });
  };

  const resetProjectionHistory = (session: ProjectionSession): void => {
    session.nextRowId = 1;
    session.activeTurnId = null;
    session.userRows.clear();
    session.assistantRows.clear();
    session.reasoningRows.clear();
    session.toolRows.clear();
    session.snapshot.rows = {
      window: [],
      totalCount: 0,
      firstRowId: null,
    };
    session.snapshot.pendingInteractions = [];
    for (const [interactionId, pending] of pendingInteractions) {
      if (pending.sessionId === session.snapshot.sessionId) {
        pendingInteractions.delete(interactionId);
      }
    }
  };

  const hasModelSelection = (
    session: ProjectionSession,
    selection: GooseModelSelection,
  ): boolean =>
    session.snapshot.config.provider === selection.providerId &&
    session.snapshot.config.model === selection.modelId &&
    session.snapshot.config.thought ===
      (selection.options?.reasoningLevel ?? DEFAULT_GOOSE_THINKING_EFFORT);

  const publishModel = (id: string, session: ProjectionSession) => {
    advanceRevision(session);
    const { revision, config, availability } = session.snapshot;
    fireConversationSnapshot(id, "online", [{
      op: "state.updated", patch: structuredClone({ revision, config, availability }),
    }]);
  };

  const syncModel = (id: string) => {
    const model = runtime.selectedModel?.(id);
    const session = sessions.get(id);
    if (!session?.loaded) return;
    const enabled = Boolean(model && runtime.catalog?.canSwitch);
    const availability = session.snapshot.availability;
    if (availability.switchModelConfig.allowed === enabled &&
        (!model || session.snapshot.config.model === model)) return;
    availability.switchModelConfig = enabled ? allowed : unsupported(managedModel);
    if (model) applyModelSelection(session, { providerId: "goose", modelId: model });
    publishModel(id, session);
  };

  const modelsSubscription = runtime.onModelsChanged?.(() => {
    for (const subscription of conversationSubscriptions.values()) {
      if (subscription.sessionId) syncModel(subscription.sessionId);
    }
  });

  const canSelect = (path: string, selection: GooseModelSelection) =>
    selection.providerId === "goose" &&
    (selection.options?.reasoningLevel ?? DEFAULT_GOOSE_THINKING_EFFORT) === DEFAULT_GOOSE_THINKING_EFFORT &&
    runtime.canSelectModel?.(path, selection.modelId);

  const changeSelection = async (id: string, session: ProjectionSession, selection: GooseModelSelection) => {
    if (session.loadingHistory || session.switchingModel) return false;
    if (hasModelSelection(session, selection)) return true;
    if (session.activeTurnId || session.snapshot.queue.items.length ||
        !canSelect(session.workspacePath || workspacePath, selection)) return false;
    session.switchingModel = true;
    try {
      if (!await runtime.selectModel(id, selection.modelId)) return false;
    } finally {
      session.switchingModel = false;
    }
    // The catalog listener can publish the confirmed selection before selectModel returns.
    if (hasModelSelection(session, selection)) return true;
    applyModelSelection(session, selection);
    publishModel(id, session);
    return true;
  };

  const activeTurn = (session: ProjectionSession) => {
    if (!session.activeTurnId) session.activeTurnId = crypto.randomUUID();
    return session.activeTurnId;
  };

  const queueText = (session: ProjectionSession, rowId: number, offset: number | null) => {
    const id = session.snapshot.sessionId;
    let batch = streamBatches.get(id);
    if (!batch) {
      batch = {
        fromSeq: session.snapshot.seq,
        offsets: new Map(),
        timer: window.setTimeout(() => fireConversationSnapshot(id, "online", []), offset === null ? 0 : 32),
      };
      streamBatches.set(id, batch);
    }
    if (!batch.offsets.has(rowId)) batch.offsets.set(rowId, offset);
  };

  const applySessionUpdate = (notification: SessionNotification) => {
    const session = ensureSession(notification.sessionId);
    if (!session.loaded && !session.loadingHistory) return;
    const update = notification.update;
    const now = createdAtOfNotification(notification);
    const resumed = !!session.resumedRunId && session.resumedRunId === notification.runId;
    if (update.sessionUpdate === "user_message_chunk") {
      if (!session.loadingHistory && !resumed) return;
      const text = textOfContent(update.content);
      if (!text) return;
      const key = update.messageId ?? `user:${session.nextRowId}`;
      const rowId = session.userRows.get(key);
      const existing =
        rowId === undefined ? undefined : rowById(session, rowId);
      if (existing?.kind === "userInput") {
        if (!session.loadingHistory) return;
        const attachment = session.workspacePath && attachments.restore({
          workspacePath: session.workspacePath, sessionId: notification.sessionId,
        }, text);
        const suffix = text === "[Image attachment]" ? "\n〔图片附件，历史记录不保留原图〕" : text;
        replaceRow(session, existing.rowId, attachment ? {
          ...existing,
          attachments: [...(existing.attachments ?? []), attachment],
        } : { ...existing, text: existing.text + suffix });
      } else {
        const turnId = resumed ? notification.runId! : crypto.randomUUID();
        session.activeTurnId = turnId;
        appendRow(session, {
          kind: "turnHeader",
          turnId,
          createdAt: now,
          createdAtSeq: session.snapshot.seq,
          origin: "userInput",
          executionKind: "agent",
          sourceCommandId: key,
          state: resumed ? "running" : notification.outcome?.status === "cancelled" ? "completedInterrupted"
            : notification.outcome?.status === "failed" ? "failed" : "completedSuccess",
          startedAt: notification.outcome?.startedAt ?? now,
          endedAt: notification.outcome?.endedAt,
        });
        session.userRows.set(
          key,
          appendRow(session, {
            kind: "userInput",
            turnId,
            createdAt: now,
            createdAtSeq: session.snapshot.seq,
            text,
            origin: "realUser",
            sourceCommandId: key,
            rootSourceCommandId: key,
            clientId: "goose-history",
          }),
        );
      }
    } else if (update.sessionUpdate === "agent_message_chunk" ||
               update.sessionUpdate === "agent_thought_chunk") {
      const turnId = activeTurn(session);
      const text = textOfContent(update.content);
      if (!text) return;
      const assistant = update.sessionUpdate === "agent_message_chunk";
      const rows = assistant ? session.assistantRows : session.reasoningRows;
      const key = notification.runId
        ? JSON.stringify([notification.runId, update.messageId ?? null])
        : update.messageId ?? turnId;
      const rowId = rows.get(key);
      const existing = rowId === undefined ? undefined : rowById(session, rowId);
      if (existing?.kind === "assistantText" || existing?.kind === "reasoning") {
        if (!session.loadingHistory) queueText(session, existing.rowId, existing.text.length);
        replaceRow(session, existing.rowId, { ...existing, text: existing.text + text });
      } else {
        const entityId = assistant && notification.runId ? key : undefined;
        const storageKey = entityId && runtime.reactionKey?.(notification.sessionId, entityId);
        let feedback: "like" | "dislike" | undefined;
        if (storageKey && session.loadingHistory) {
          try {
            const saved = localStorage.getItem(storageKey);
            if (saved === "like" || saved === "dislike") feedback = saved;
          } catch {
            // A disabled storage backend must not block history replay.
          }
        }
        const id = appendRow(session, {
          ...(assistant ? { kind: "assistantText" as const, model: "goose",
            ...(storageKey ? { entityId, feedback } : {}) } : { kind: "reasoning" as const }),
          turnId,
          createdAt: now,
          createdAtSeq: session.snapshot.seq,
          text,
          state: session.loadingHistory && !resumed ? "complete" : "streaming",
        });
        rows.set(key, id);
        if (!session.loadingHistory) queueText(session, id, null);
      }
      bump(session);
      return;
    } else if (
      update.sessionUpdate === "tool_call" ||
      update.sessionUpdate === "tool_call_update"
    ) {
      const turnId = activeTurn(session);
      const rowId = session.toolRows.get(update.toolCallId);
      const existing =
        rowId === undefined ? undefined : rowById(session, rowId);
      const outputText = textOfToolOutput(update);
      if (existing?.kind === "toolCall") {
        replaceRow(session, existing.rowId, {
          ...existing,
          toolName: update.name ?? existing.toolName,
          status: update.status ? toolStatus(update.status) : existing.status,
          inputText:
            update.rawInput === undefined
              ? existing.inputText
              : typeof update.rawInput === "string"
                ? update.rawInput
                : JSON.stringify(update.rawInput, null, 2),
          input: update.rawInput ?? existing.input,
          output: outputText ? { text: outputText } : existing.output,
          ...(update.status === "failed"
            ? {
                error: {
                  code: "goose.tool.failed",
                  message: outputText || "工具执行失败",
                },
              }
            : {}),
          ...(update.status === "completed" || update.status === "failed"
            ? { endedAt: now }
            : {}),
        });
      } else {
        const inputText =
          update.rawInput === undefined
            ? ""
            : typeof update.rawInput === "string"
              ? update.rawInput
              : JSON.stringify(update.rawInput, null, 2);
        session.toolRows.set(
          update.toolCallId,
          appendRow(session, {
            kind: "toolCall",
            turnId,
            createdAt: now,
            createdAtSeq: session.snapshot.seq,
            toolCallId: update.toolCallId,
            toolName:
              update.name ??
              ("title" in update ? update.title : null) ??
              "tool",
            status: toolStatus(update.status),
            inputText,
            input: update.rawInput,
            output: outputText ? { text: outputText } : undefined,
            startedAt: now,
          }),
        );
      }
      bump(session);
      if (session.loadingHistory) return;
      const tool = rowById(session, session.toolRows.get(update.toolCallId)!);
      if (tool?.kind === "toolCall") {
        fireConversationSnapshot(notification.sessionId, "online", [{
          op: existing ? "row.upserted" : "row.appended", row: structuredClone(tool),
        }]);
      }
      return;
    } else if (update.sessionUpdate === "session_info_update" && update.title) {
      session.title = displayTaskTitle(update.title);
      session.snapshot.meta = { title: session.title, titleSource: "generated" };
    } else if (update.sessionUpdate === "usage_update") {
      session.snapshot.usage.contextWindow = {
        usedTokens: update.used,
        maxTokens: update.size,
        autoCompactThresholdTokens: null,
      };
    }
    bump(session);
    if (session.loadingHistory) return;
    fireConversationSnapshot(notification.sessionId);
    fireSessionsIndexSnapshot();
  };

  const readProjection = async (
    sessionId: string,
  ): Promise<void> => {
    const session = ensureSession(sessionId);
    if (session.activeTurnId || session.interrupting || session.switchingModel || session.snapshot.queue.items.length) {
      throw new Error("请等待当前回复和排队消息处理完毕后再重新加载");
    }
    const { title } = session;
    const { phase } = session.snapshot.control;
    const pending = session.snapshot.pendingInteractions[0];
    session.loadingHistory = true;
    try {
      const response = await runtime.loadSession(
        sessionId,
        session.workspacePath ?? workspacePath,
        runId => {
          resetProjectionHistory(session);
          session.resumedRunId = runId;
        },
      );
      applyLoadedConfiguration(session, response);
      session.loaded = true;
      const run = response.activeRun;
      session.activeTurnId = run?.runId ?? null;
      if (run) {
        markRunning(session, run.runId, run.startedAt);
        session.turnDone = followPrompt(sessionId, run.completion, run.runId);
      }
      advanceRevision(session);
    } finally {
      session.loadingHistory = false;
    }
    fireConversationSnapshot(sessionId, "initial");
    if (title !== session.title || phase !== session.snapshot.control.phase ||
        pending !== session.snapshot.pendingInteractions[0]) {
      fireSessionsIndexSnapshot();
    }
  };

  const projectionReads = new Map<string, Promise<void>>();
  const loadProjectionSession = (sessionId: string) => {
    const pending = projectionReads.get(sessionId);
    if (pending) return pending;
    const request = readProjection(sessionId)
      .finally(() => projectionReads.delete(sessionId));
    projectionReads.set(sessionId, request);
    return request;
  };

  const publishTurn = (session: ProjectionSession, changes: ConversationDelta[] = []) => {
    const { sessionId, revision, control, inputRouting, queue, meta } = session.snapshot;
    changes.push({ op: "state.updated", patch: structuredClone({ revision, control, inputRouting, queue, meta }) });
    fireConversationSnapshot(sessionId, "online", changes);
  };

  const finishPrompt = (sessionId: string, error?: unknown, stopped = false, timing?: PromptTiming) => {
    const session = ensureSession(sessionId);
    const now = Date.now();
    const changes: ConversationDelta[] = [];
    const rows = session.snapshot.rows.window;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i]!;
      if (row.kind === "assistantText" && row.state === "streaming") {
        row.state = error ? "failed" : "complete";
      } else if (row.kind === "reasoning" && row.state === "streaming") {
        row.state = error || stopped ? "interrupted" : "complete";
      } else if (row.kind === "turnHeader") {
        if (row.state === "running") {
          row.state = stopped ? "completedInterrupted" : error ? "failed" : "completedSuccess";
          if (timing) row.startedAt = timing.startedAt;
          row.endedAt = timing?.endedAt ?? now;
          changes.push({ op: "row.upserted", row: { ...row } });
        }
        break;
      } else continue;
      changes.push({ op: "row.upserted", row: { ...row } });
    }
    session.snapshot.control = {
      ...session.snapshot.control,
      phase: stopped ? "completedInterrupted" : error ? "error" : "completedSuccess",
      canStop: false,
      stopState: "idle",
      stopTargetKind: "unknown",
      activeWorks: [],
      lastError: error
        ? {
            code: "goose.prompt.failed",
            message: error instanceof Error ? error.message : String(error),
            recoverable: true,
            at: now,
            source: "runtime",
          }
        : null,
    };
    session.activeTurnId = null;
    session.resumedRunId = undefined;
    const queue = session.snapshot.queue;
    if (!session.interrupting && queue.items.length && (error || stopped)) {
      queue.autoDrain = false;
      queue.pauseReason = stopped ? "stopped" : "error";
    }
    if (!disposed && queue.autoDrain && queue.items.length && drainQueue(sessionId, session, changes)) return;
    session.snapshot.inputRouting = { mode: queue.items.length ? "choice" : "startNow" };
    bump(session);
    publishTurn(session, changes);
    fireSessionsIndexSnapshot();
  };

  const followPrompt = async (sessionId: string, completion: Promise<PromptCompletion>, turnId: string): Promise<"succeeded" | "failed" | "stopped"> => {
    try {
      const result = await completion;
      if (ensureSession(sessionId).activeTurnId !== turnId) return "stopped";
      finishPrompt(sessionId, undefined, result.stopReason === "cancelled", result.timing);
      return result.stopReason === "cancelled" ? "stopped" : "succeeded";
    } catch (error) {
      if (ensureSession(sessionId).activeTurnId === turnId) {
        finishPrompt(sessionId, error, false, error instanceof PromptFailure ? error.timing : undefined);
      }
      return "failed";
    }
  };

  const markRunning = (session: ProjectionSession, sourceCommandId: string, now: number) => {
    session.snapshot.control = {
      ...session.snapshot.control,
      phase: "running",
      canStop: true,
      stopState: "stoppable",
      stopTargetKind: "assistant",
      activeWorks: [{ kind: "primaryTurn", sourceCommandId, startedAt: now }],
      lastError: null,
    };
    session.snapshot.inputRouting = { mode: "enqueue" };
  };

  async function prepareInput(sessionId: string, path: string, text: string, existing: AttachmentRef[] = []) {
    const target = { workspacePath: path, sessionId };
    const refs = text.includes('/praxis/workspaces/')
      ? existing.concat(await attachments.projectFiles(target, text, 16 - existing.length))
      : existing;
    return { refs, blocks: refs.length ? attachments.resolve(target, refs, text) : undefined };
  }

  const startPrompt = (
    sessionId: string,
    text: string,
    sourceCommandId: string,
    clientId: string,
    refs?: AttachmentRef[],
    blocks?: ConversationContentBlock[],
    changes: ConversationDelta[] = [],
  ) => {
    const session = ensureSession(sessionId);
    const turnId = crypto.randomUUID();
    session.activeTurnId = turnId;
    const now = Date.now();
    appendRow(session, {
      kind: "turnHeader",
      turnId,
      createdAt: now,
      createdAtSeq: session.snapshot.seq,
      origin: "userInput",
      executionKind: "agent",
      sourceCommandId,
      state: "running",
      startedAt: now,
    });
    appendRow(session, {
      kind: "userInput",
      turnId,
      createdAt: now,
      createdAtSeq: session.snapshot.seq,
      text,
      origin: "realUser",
      sourceCommandId,
      rootSourceCommandId: sourceCommandId,
      ...(refs?.length ? { attachments: refs.map((ref, i) => previewRef(ref, blocks?.[i])) } : {}),
      clientId,
    });
    markRunning(session, sourceCommandId, now);
    bump(session);
    for (const row of session.snapshot.rows.window.slice(-2)) {
      if (row.kind === "turnHeader" || row.kind === "userInput") {
        changes.push({ op: "row.appended", row: structuredClone(row) });
      }
    }
    publishTurn(session, changes);
    fireSessionsIndexSnapshot();
    if (blocks?.length && text.trim()) blocks.unshift({ type: "text", text });
    session.turnDone = followPrompt(sessionId, runtime.prompt(sessionId, blocks?.length ? blocks : text), turnId);
    return session.turnDone;
  };

  const queueScope = (id: string, session: ProjectionSession) =>
    runtime.attachmentScope(id, session.workspacePath || workspacePath);

  async function interruptForInput(id: string, session: ProjectionSession): Promise<boolean> {
    const scope = queueScope(id, session);
    if (!scope || session.interrupting || !session.turnDone) return false;
    session.interrupting = true;
    try {
      await runtime.cancel(id);
      const result = await session.turnDone;
      return result !== "failed" && !disposed && sessions.get(id) === session && queueScope(id, session) === scope;
    } catch {
      return false;
    } finally {
      session.interrupting = false;
    }
  }

  function drainQueue(id: string, session: ProjectionSession, changes: ConversationDelta[] = []): boolean {
    const queue = session.snapshot.queue;
    const next = queue.items[0];
    if (disposed || session.activeTurnId || session.interrupting || !queue.autoDrain || !next || next.editLock) return false;
    let blocks: ConversationContentBlock[] | undefined;
    try {
      if (!session.queueScope || queueScope(id, session) !== session.queueScope) {
        throw new Error("工作区已变更，请删除排队消息并重新发送");
      }
      if (next.attachments.length) {
        blocks = attachments.resolve({ workspacePath: session.workspacePath || workspacePath, sessionId: id },
          next.attachments, next.text);
      }
    } catch (error) {
      queue.autoDrain = false;
      queue.pauseReason = "error";
      session.snapshot.control.lastError = {
        code: "praxis.queue.failed", message: error instanceof Error ? error.message : "无法发送排队消息",
        recoverable: true, at: Date.now(), source: "runtime",
      };
      return false;
    }
    queue.items.shift();
    runtime.promoteLocalSession(id, next.text);
    void startPrompt(id, next.text, next.sourceCommandId, next.clientId, next.attachments, blocks, changes);
    return true;
  }

  const closeInteraction = (requestId: string) => {
    const pending = pendingInteractions.get(requestId);
    if (!pending) return;
    pendingInteractions.delete(requestId);
    const session = ensureSession(pending.sessionId);
    session.snapshot.pendingInteractions =
      session.snapshot.pendingInteractions.filter(
        (interaction) =>
          interaction.interactionId !== requestId,
      );
    for (const row of session.snapshot.rows.window) {
      if (
        row.kind === "toolCall" &&
        row.approvalInteractionId === requestId
      ) {
        row.status = "running";
        delete row.approvalInteractionId;
      }
    }
    bump(session);
    fireConversationSnapshot(pending.sessionId);
    fireSessionsIndexSnapshot();
  };

  runtime.subscribe((event: GooseAcpEvent) => {
    if (event.type === "permission.closed") {
      closeInteraction(event.payload.requestId);
      return;
    }
    if (event.type === "session.update") {
      applySessionUpdate(event.payload);
      return;
    }
    if (event.type === "permission.request") {
      const { requestId, request } = event.payload;
      const session = ensureSession(request.sessionId);
      pendingInteractions.set(requestId, {
        sessionId: request.sessionId,
        kind: "permission",
      });
      const rowId = session.toolRows.get(request.toolCall.toolCallId);
      const row = rowId === undefined ? undefined : rowById(session, rowId);
      if (row?.kind === "toolCall") {
        replaceRow(session, row.rowId, {
          ...row,
          status: "pendingApproval",
          approvalInteractionId: requestId,
        });
      }
      session.snapshot.pendingInteractions.push({
        interactionId: requestId,
        kind: "permission",
        anchorRowId: rowId ?? null,
        createdAt: Date.now(),
        payload: {
          kind: "permission",
          toolCallId: request.toolCall.toolCallId,
          toolName: request.toolCall.name ?? request.toolCall.title ?? "tool",
          summary: request.toolCall.title ?? "Praxis Code 请求执行工具",
          detail: request.toolCall.rawInput ?? null,
          options: request.options.map((option) => ({
            optionId: option.optionId,
            label: permissionOptionLabel(option.kind, option.name),
            ...(option.kind === "stop_run" ? { response: { decision: "deny" as const } } : {}),
            kind:
              option.kind === "stop_run" ? "custom" :
              option.kind === "allow_once"
                ? "allowOnce"
                : option.kind === "allow_always"
                  ? "allowAlways"
                  : "deny",
          })),
        },
      });
      bump(session);
      fireConversationSnapshot(request.sessionId);
      fireSessionsIndexSnapshot();
      return;
    }
    if (
      event.type === "elicitation.request" &&
      "sessionId" in event.payload.request &&
      typeof event.payload.request.sessionId === "string"
    ) {
      const { requestId, request } = event.payload;
      const sessionId = request.sessionId as string;
      const session = ensureSession(sessionId);
      pendingInteractions.set(requestId, { sessionId, kind: "elicitation" });
      session.snapshot.pendingInteractions.push({
        interactionId: requestId,
        kind: "userInput",
        anchorRowId: null,
        createdAt: Date.now(),
        payload: {
          kind: "userInput",
          prompt: request.message,
          freeText: true,
          schema: request.mode === "form" ? request.requestedSchema : undefined,
        },
      });
      bump(session);
      fireConversationSnapshot(sessionId);
      fireSessionsIndexSnapshot();
      return;
    }
    if (event.type === "disconnected") {
      runtimeLifecycle.fire({
        workspacePath,
        workspaceKey: workspacePath,
        runtimeIdentity: {
          generation: 1,
          identity: `goose:${runtime.server.pid}`,
          workspaceKey: workspacePath,
          processId: runtime.server.pid,
        },
        state: "unavailable",
      });
    }
  });

  const refreshSessions = async () => {
    let cursor: string | undefined;
    do {
      const page = await runtime.listSessions(cursor);
      for (const item of page.sessions) {
        const existing = sessions.get(item.sessionId);
        if (existing) {
          existing.workspacePath = item.cwd;
          existing.title = item.title ?? existing.title;
          existing.updatedAt = item.updatedAt
            ? Date.parse(item.updatedAt)
            : existing.updatedAt;
          continue;
        }
        sessions.set(
          item.sessionId,
          createProjectionSession(item.sessionId, {
            title: item.title,
            updatedAt: item.updatedAt,
            workspacePath: item.cwd,
          }),
        );
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  };

  runtime.onSessionsChanged(() => {
    void refreshSessions().then(() => fireSessionsIndexSnapshot());
  });

  const accepted = (
    envelope: CommandEnvelope,
    result?: CommandAck["result"],
  ): CommandAck => ({
    commandId: envelope.commandId,
    status: "accepted",
    revisionAtDecision: envelope.sessionId
      ? (sessions.get(envelope.sessionId)?.snapshot.revision ?? 0)
      : 0,
    ...(result ? { result } : {}),
  });

  const rejected = (
    envelope: CommandEnvelope,
    reasonCode: string,
  ): CommandAck => ({
    commandId: envelope.commandId,
    status: "rejected",
    reasonCode,
    revisionAtDecision: envelope.sessionId
      ? (sessions.get(envelope.sessionId)?.snapshot.revision ?? 0)
      : 0,
  });

  const implemented: Partial<IZCodeAgentService> = {
    ...attachments.methods,
    ...workspaceAutomations(runtime, async (job, active, started) => {
      const { sessionId } = await runtime.createSession(job.workspacePath, [], { title: job.title });
      if (!active()) throw new Error("工作区已变更");
      const modelId = job.modelSelection?.modelId ?? DEFAULT_GOOSE_MODEL;
      if (modelId !== DEFAULT_GOOSE_MODEL) {
        const transport = await runtime.getTransport(job.workspacePath);
        const wsId = workspaceIdFromPath(job.workspacePath);
        if (!transport || !wsId || !active()) throw new Error("模型不可用");
        const remoteId = runtime.resolveRemoteSessionId(sessionId);
        const catalog = await transport.agentCatalog(wsId, remoteId);
        if (!active()) throw new Error("工作区已变更");
        if (catalog.currentModelId !== modelId) await transport.agentCatalog(wsId, remoteId, modelId);
      }
      if (!active()) throw new Error("定时任务已取消");
      const projection = createProjectionSession(sessionId, { workspacePath: job.workspacePath, title: job.title });
      projection.loaded = true;
      applyModelSelection(projection, { providerId: "goose", modelId });
      sessions.set(sessionId, projection);
      runtime.promoteLocalSession(sessionId, job.title);
      started(sessionId);
      return startPrompt(sessionId, job.prompt, crypto.randomUUID(), "praxis-automation");
    }),
    prepareStorage: async () => {},
    getStorageStartupState: async () => null,
    onDynamicStorageStartupState: () => () => ({ dispose() {} }),
    initialize: async () => ({
      available: true,
      workspaceKey: workspacePath,
      protocolName: "Goose ACP",
      protocolVersion: 1,
      transportKind: "websocket",
    }),
    syncAppRuntimePreferences: async () => {},
    syncDynamicWorkflowUserMode: async () => {},
    getWorkspaceRuntimeIdentity: async () => ({
      generation: 1,
      identity: `goose:${runtime.server.pid}`,
      processId: runtime.server.pid,
      workspaceKey: workspacePath,
    }),
    readWorkspacePresentation: async (params) => ({
      workspace: {
        workspacePath: params.workspacePath,
        workspaceKey: params.workspaceIdentity ?? params.workspacePath,
        ...(params.workspaceIdentity
          ? { workspaceIdentity: params.workspaceIdentity }
          : {}),
      },
      mode: "build",
      slashCommands: [],
    }),
    helloConversationV4: async () => ({
      kind: "hello",
      protocolVersion: V4_WIRE_PROTOCOL_VERSION,
      connectionId: `goose-${runtime.server.pid}`,
      clientMode: "desktop-continuous",
      deliveryProfile: "continuous",
      serverTime: Date.now(),
      capabilities: {
        nativeDialogs: true,
        localTerminal: false,
        binaryFrames: false,
        compression: "none",
        independentPlanState: true,
        historyFirst: true,
      },
      auth: { userId: runtime.session.user.user_id },
    }),
    initializeConversationV4: async () => {},
    subscribeConversationV4: async (params) => {
      const session = ensureSession(params.sessionId);
      attachments.focus({ workspacePath: session.workspacePath || workspacePath, sessionId: params.sessionId });
      if (!session.loaded) {
        await loadProjectionSession(params.sessionId);
      }
      syncModel(params.sessionId);
      const id = crypto.randomUUID();
      conversationSubscriptions.set(id, {
        id,
        ordinal: 0,
        sessionId: params.sessionId,
      });
      queueMicrotask(() =>
        fireConversationSnapshot(params.sessionId, "initial", undefined, id),
      );
      return {
        ack: {
          subscriptionId: id,
          mode: "snapshot",
          logEpoch: session.snapshot.logEpoch,
        },
      };
    },
    resyncConversationV4: async (params) => {
      const subscription = conversationSubscriptions.get(params.subscriptionId);
      if (!subscription?.sessionId)
        throw new Error("fault.subscription.notOwned");
      queueMicrotask(() =>
        fireConversationSnapshot(subscription.sessionId!, "recovery", undefined, subscription.id),
      );
      return {
        ack: {
          subscriptionId: params.subscriptionId,
          mode: "snapshot",
          logEpoch: ensureSession(subscription.sessionId).snapshot.logEpoch,
        },
      };
    },
    unsubscribeConversationV4: async (params) => {
      conversationSubscriptions.delete(params.subscriptionId);
    },
    conversationRowsRangeV4: async (params) => {
      const session = ensureSession(params.sessionId);
      const before = params.beforeRowId ?? Number.POSITIVE_INFINITY;
      const rows = session.snapshot.rows.window.filter(
        (row) => row.rowId < before,
      );
      const page = rows.slice(Math.max(0, rows.length - params.limit));
      return {
        rows: structuredClone(page),
        atSeq: session.snapshot.seq,
        atRevision: session.snapshot.revision,
        atLogEpoch: session.snapshot.logEpoch,
        hasMore: page.length < rows.length,
      };
    },
    conversationPlansV4: async (params) => {
      const session = ensureSession(params.sessionId);
      return {
        plans: [],
        atSeq: session.snapshot.seq,
        atLogEpoch: session.snapshot.logEpoch,
      };
    },
    conversationWorkflowRunsV4: async () => ({ runs: [] }),
    supportsConversationQuoteComment: async () => false,
    queryConversationCommandsV4: async (params) => ({
      results: params.commands.map((key) => ({
        key,
        result: commandAcks.get(key.commandId) ?? "unknown",
      })),
    }),
    sendConversationCommandV4: async ({ workspacePath: commandWorkspacePath, envelope }) => {
      const existing = commandAcks.get(envelope.commandId);
      if (existing) return existing;
      let ack: CommandAck;
      const targetWorkspacePath = commandWorkspacePath || workspacePath;
      const rejectInput = (reason: string) => {
        const result = rejected(envelope, reason);
        commandAcks.set(envelope.commandId, result);
        return result;
      };
      if (envelope.type === "createSession") {
        const payload = envelope.payload as {
          additionalDirectories?: string[];
          config?: { modelSelection?: GooseModelSelection };
          firstInput?: { modelSelection?: GooseModelSelection; text: string; attachments?: unknown[] };
        };
        if (payload.firstInput?.attachments?.length) return rejectInput("请在当前会话中添加附件");
        if (payload.additionalDirectories?.length) return rejectInput("请仅使用当前工作区中的文件");
        const selection = payload.firstInput?.modelSelection ??
          payload.config?.modelSelection ?? {
            providerId: "goose",
            modelId: DEFAULT_GOOSE_MODEL,
            options: { reasoningLevel: DEFAULT_GOOSE_THINKING_EFFORT },
          };
        if (
          selection.providerId !== "goose" ||
          (selection.modelId !== DEFAULT_GOOSE_MODEL && !canSelect(targetWorkspacePath, selection)) ||
          (selection.options?.reasoningLevel ?? DEFAULT_GOOSE_THINKING_EFFORT) !== DEFAULT_GOOSE_THINKING_EFFORT
        ) return rejectInput(managedModel);
        const deferred = !payload.firstInput || payload.firstInput.text.includes('/praxis/workspaces/');
        const catalog = runtime.catalog;
        const inheritsDefault = catalog?.sessionId === null &&
          catalog.workspaceId === workspaceIdFromPath(targetWorkspacePath) &&
          catalog.currentModelId === selection.modelId;
        const created = await runtime.createSession(targetWorkspacePath, [], { draft: deferred });
        let prepared: Awaited<ReturnType<typeof prepareInput>> | undefined;
        try {
          if (payload.firstInput) {
            prepared = await prepareInput(created.sessionId, targetWorkspacePath, payload.firstInput.text);
          }
          if (selection.modelId !== DEFAULT_GOOSE_MODEL && !(inheritsDefault && runtime.catalog === catalog) &&
              !await runtime.selectModel(created.sessionId, selection.modelId)) {
            throw new Error(managedModel);
          }
        } catch (error) {
          if (deferred) await runtime.deleteSession(created.sessionId);
          return rejectInput(error instanceof Error ? error.message : "无法读取附件");
        }
        const projection = createProjectionSession(created.sessionId, {
          draft: payload.firstInput === undefined,
          workspacePath: targetWorkspacePath,
        });
        projection.loaded = true;
        applyModelSelection(projection, selection);
        sessions.set(created.sessionId, projection);
        if (payload.firstInput) {
          runtime.rememberManualSession?.(created.sessionId);
          runtime.promoteLocalSession(created.sessionId, payload.firstInput.text);
          startPrompt(
            created.sessionId,
            payload.firstInput.text,
            envelope.commandId,
            envelope.clientId,
            prepared?.refs,
            prepared?.blocks,
          );
          ack = accepted(envelope, {
            type: "createSession",
            sessionId: created.sessionId,
            input: {
              delivery: "startNow",
              inputId: envelope.commandId,
            },
          });
        } else {
          ack = accepted(envelope, {
            type: "createSession",
            sessionId: created.sessionId,
          });
          fireSessionsIndexSnapshot();
        }
      } else if (envelope.type === "sendText" && envelope.sessionId) {
        const session = ensureSession(envelope.sessionId);
        if (commandWorkspacePath && session.workspacePath && session.workspacePath !== commandWorkspacePath) {
          return rejectInput("会话与当前工作区不匹配");
        }
        if (session.switchingModel) return rejectInput("正在切换模型，请稍后发送");
        if (!session.workspacePath) session.workspacePath = targetWorkspacePath;
        const payload = envelope.payload as {
          modelSelection?: GooseModelSelection;
          text?: string;
          attachments?: AttachmentRef[];
          context_refs?: unknown[];
        };
        const delivery = envelope.payload as {
          requestedDelivery?: "startNow" | "queue" | "guide";
          heldQueueDisposition?: "clearQueueAndSend" | "keepQueueAndSend";
          expectedHeldQueueItemIds?: string[];
        };
        if (payload.context_refs?.length) return rejectInput("当前无法导入分享上下文");
        let blocks: ConversationContentBlock[] | undefined;
        let refs: AttachmentRef[];
        try {
          ({ refs, blocks } = await prepareInput(envelope.sessionId, session.workspacePath || workspacePath, payload.text ?? "", payload.attachments));
        } catch (error) {
          return rejectInput(error instanceof Error ? error.message : "无法读取附件");
        }
        if (
          payload.modelSelection &&
          !await changeSelection(envelope.sessionId, session, payload.modelSelection)
        ) {
          return rejectInput(managedModel);
        }
        const text = payload.text ?? "";
        if (session.loadingHistory) return rejectInput("正在加载会话，请稍后发送");
        const queue = session.snapshot.queue;
        if (session.interrupting) return rejectInput("正在等待上一轮停止");
        const interrupt = session.snapshot.control.phase === "running" && delivery.requestedDelivery === "startNow";
        if (interrupt) {
          if (!await interruptForInput(envelope.sessionId, session)) return rejectInput("无法确认上一轮已停止，请检查会话");
        } else if (session.snapshot.control.phase === "running") {
          if (delivery.requestedDelivery && delivery.requestedDelivery !== "queue") {
            return rejectInput("生成期间请使用排队发送");
          }
          const scope = queueScope(envelope.sessionId, session);
          if (!scope || (queue.items.length && scope !== session.queueScope)) return rejectInput("工作区已变更，请检查待发消息");
          if (queue.items.length >= 20) return rejectInput("待发消息已满，请等待前面的消息完成");
          session.queueScope = scope;
          queue.items.push({
            sourceCommandId: envelope.commandId, queueItemId: envelope.commandId, clientId: envelope.clientId,
            inputOrigin: "desktop", kind: "sendText", text, attachments: refs,
            delivery: { requested: delivery.requestedDelivery ?? "auto", admitted: "queue" },
            order: { admissionSeq: session.snapshot.seq + 1 }, steer: { state: "notRequested" },
            dispatch: { state: "queued" }, admittedAt: Date.now(),
          });
          bump(session);
          const queued = accepted(envelope, { type: "inputAccepted", delivery: "queue", inputId: envelope.commandId });
          commandAcks.set(envelope.commandId, queued);
          publishTurn(session);
          return queued;
        }
        if (!interrupt && queue.items.length) {
          const expected = delivery.expectedHeldQueueItemIds;
          if (!delivery.heldQueueDisposition || expected?.length !== queue.items.length ||
              queue.items.some((item, i) => item.queueItemId !== expected[i])) return rejectInput("排队消息已变更，请重新确认");
          if (delivery.heldQueueDisposition === "clearQueueAndSend") session.snapshot.queue = { items: [], autoDrain: true };
        }
        if (!session.title && text.trim()) {
          const generatedTitle = displayTaskTitle(text.trim().split("\n")[0] ?? "").slice(0, 60) || "新会话";
          session.title = generatedTitle;
          session.snapshot.meta = { title: generatedTitle, titleSource: "generated" };
        }
        runtime.rememberManualSession?.(envelope.sessionId);
        runtime.promoteLocalSession(envelope.sessionId, text);
        startPrompt(
          envelope.sessionId,
          text,
          envelope.commandId,
          envelope.clientId,
          refs,
          blocks,
        );
        ack = accepted(envelope, {
          type: "inputAccepted",
          delivery: "startNow",
          inputId: envelope.commandId,
        });
      } else if (envelope.sessionId && ["deleteQueueItem", "reorderQueueItem", "setAutoDrain", "lockQueueItemEdit", "releaseQueueItemEdit", "editQueueItem", "sendQueuedNow"].includes(envelope.type)) {
        const session = ensureSession(envelope.sessionId);
        if (commandWorkspacePath && session.workspacePath !== commandWorkspacePath) return rejectInput("会话与当前工作区不匹配");
        if (session.loadingHistory) return rejectInput("正在加载会话，请稍后发送");
        const queue = session.snapshot.queue;
        if (session.interrupting) return rejectInput("正在等待上一轮停止");
        const payload = envelope.payload as {
          queueItemId: string; beforeQueueItemId: string | null; autoDrain: boolean;
          editorId: string; newText: string; attachments?: AttachmentRef[]; modelSelection?: GooseModelSelection;
        };
        if (envelope.type === "setAutoDrain") {
          queue.autoDrain = payload.autoDrain;
          queue.pauseReason = queue.autoDrain ? undefined : "manual";
        } else {
          const index = queue.items.findIndex(item => item.queueItemId === payload.queueItemId);
          if (index < 0) return rejectInput("排队消息已变更");
          const item = queue.items[index]!;
          if (envelope.type === "lockQueueItemEdit") {
            if (item.editLock) return rejectInput("该消息正在编辑");
            item.editLock = { editorId: payload.editorId, clientId: envelope.clientId, inputOrigin: "desktop" };
          } else if (envelope.type === "releaseQueueItemEdit" || envelope.type === "editQueueItem") {
            if (!item.editLock || item.editLock.clientId !== envelope.clientId ||
                (envelope.type === "editQueueItem" && item.editLock.editorId !== payload.editorId)) {
              return rejectInput("guard.queueEditLockLost");
            }
            if (envelope.type === "editQueueItem") {
              if (payload.modelSelection && !hasModelSelection(session, payload.modelSelection)) return rejectInput(managedModel);
              const refs = payload.attachments ?? item.attachments;
              if (!payload.newText.trim() && !refs.length) return rejectInput("消息不能为空");
              try {
                if (refs.length) attachments.resolve({ workspacePath: session.workspacePath || workspacePath,
                  sessionId: envelope.sessionId }, refs, payload.newText);
              } catch {
                return rejectInput("无法读取附件");
              }
              item.text = payload.newText;
              item.attachments = refs;
            }
            delete item.editLock;
          } else {
            if (item.editLock) return rejectInput("该消息正在编辑");
            const remaining = queue.items.filter((_, i) => i !== index);
            if (envelope.type === "sendQueuedNow") {
              if (!session.queueScope || queueScope(envelope.sessionId, session) !== session.queueScope) return rejectInput("工作区已变更");
              if (session.activeTurnId && !await interruptForInput(envelope.sessionId, session)) return rejectInput("无法确认上一轮已停止");
              remaining.unshift(item);
              queue.autoDrain = true;
              delete queue.pauseReason;
            } else if (envelope.type === "reorderQueueItem") {
              const before = payload.beforeQueueItemId === null ? remaining.length :
                remaining.findIndex(entry => entry.queueItemId === payload.beforeQueueItemId);
              if (before < 0) return rejectInput("排队顺序已变更");
              remaining.splice(before, 0, item);
            }
            queue.items = remaining;
          }
        }
        if (!queue.items.length) session.snapshot.queue = { items: [], autoDrain: true };
        if (!drainQueue(envelope.sessionId, session)) {
          if (!session.activeTurnId) session.snapshot.inputRouting = { mode: queue.items.length ? "choice" : "startNow" };
          bump(session);
          publishTurn(session);
        }
        ack = accepted(envelope);
      } else if (envelope.type === "stop" && envelope.sessionId) {
        try {
          await runtime.cancel(envelope.sessionId);
          ack = accepted(envelope);
        } catch {
          ack = rejected(envelope, "运行时未确认停止，请重试");
        }
      } else if (envelope.type === "setFollowupMode" && envelope.sessionId) {
        const { mode } = envelope.payload as { mode?: "guide" | "queue" };
        ack = mode === "queue" ? accepted(envelope) : rejected(envelope, "当前工作区仅支持排队发送");
      } else if (envelope.type === "switchCollaborationMode" && envelope.sessionId) {
        ack = rejected(envelope, "当前工作区的执行权限由企业控制台管理");
      } else if (envelope.type === "setAssistantFeedback" && envelope.sessionId) {
        const session = sessions.get(envelope.sessionId);
        const { target, feedback } = envelope.payload as {
          target: { rowId: number; entityId: string };
          feedback: "like" | "dislike" | null;
        };
        if (!session?.loaded || session.loadingHistory ||
            (commandWorkspacePath && session.workspacePath && commandWorkspacePath !== session.workspacePath) ||
            envelope.baseLogEpoch !== session.snapshot.logEpoch || envelope.baseRevision !== session.snapshot.revision) {
          return rejectInput("会话已更新，请重新选择回复");
        }
        const row = rowById(session, target.rowId);
        if (row?.kind !== "assistantText" || row.state !== "complete" || !row.entityId ||
            row.entityId !== target.entityId || (feedback !== null && feedback !== "like" && feedback !== "dislike")) {
          return rejectInput("无法标记该回复");
        }
        const storageKey = runtime.reactionKey(envelope.sessionId, row.entityId);
        if (!storageKey) return rejectInput("工作区不可用");
        try {
          if (feedback === null) localStorage.removeItem(storageKey);
          else localStorage.setItem(storageKey, feedback);
        } catch {
          return rejectInput("无法保存本机标记");
        }
        if (feedback === null) delete row.feedback;
        else row.feedback = feedback;
        session.snapshot.seq++;
        session.snapshot.revision++;
        fireConversationSnapshot(envelope.sessionId, "online", [{ op: "row.upserted", row: { ...row } }]);
        ack = accepted(envelope);
      } else if (envelope.type === "switchModelConfig" && envelope.sessionId) {
        const payload = envelope.payload as {
          model: string;
          provider: string;
          thought: string;
        };
        const session = ensureSession(envelope.sessionId);
        if (commandWorkspacePath && session.workspacePath && session.workspacePath !== commandWorkspacePath) {
          return rejectInput("会话与当前工作区不匹配");
        }
        const selection = {
          providerId: payload.provider,
          modelId: payload.model,
          options: { reasoningLevel: payload.thought },
        };
        if (!await changeSelection(envelope.sessionId, session, selection)) return rejectInput(managedModel);
        ack = accepted(envelope);
      } else if (envelope.type === "resolveInteraction" && envelope.sessionId) {
        const payload = envelope.payload as {
          interactionId: string;
          answer: {
            optionId?: string;
            freeText?: string;
            action?: "accept" | "decline" | "cancel";
            content?: Record<string, unknown>;
          };
        };
        const pending = pendingInteractions.get(payload.interactionId);
        if (!pending || pending.sessionId !== envelope.sessionId) {
          ack = rejected(envelope, "proto.alreadyResolved");
        } else {
          if (pending.kind === "permission") {
            const confirmed = await runtime.respondPermission(payload.interactionId, payload.answer.optionId ?? null);
            if (!confirmed) return rejectInput(payload.answer.optionId === "stop-run" ? "未能停止任务，请刷新后重试" : "审批未确认，请检查当前任务状态后再试");
          } else {
            runtime.respondElicitation(
              payload.interactionId,
              payload.answer.action === "cancel"
                ? { action: "cancel" }
                : {
                    action: payload.answer.action ?? "accept",
                    content:
                      payload.answer.content ??
                      (payload.answer.freeText === undefined
                        ? {}
                        : { value: payload.answer.freeText }),
                  },
            );
          }
          closeInteraction(payload.interactionId);
          ack = accepted(envelope, {
            type: "resolveInteraction",
            resolvedBy: {
              clientId: envelope.clientId,
              optionId: payload.answer.optionId,
            },
          });
        }
      } else if (envelope.type === "deleteSession" && envelope.sessionId) {
        await runtime.deleteSession(envelope.sessionId);
        sessions.delete(envelope.sessionId);
        fireSessionsIndexSnapshot();
        ack = accepted(envelope);
      } else {
        ack = rejected(envelope, `goose.unsupported.${envelope.type}`);
      }
      commandAcks.set(envelope.commandId, ack);
      return ack;
    },
    getSessionLifecycle: async () => null,
    ensureSessionReady: async ({ sessionId }) => {
      const session = ensureSession(sessionId);
      if (!session.loaded) {
        await loadProjectionSession(sessionId);
      }
    },
    stopSessionRuntime: async ({ sessionId }) => runtime.cancel(sessionId),
    restartSessionRuntime: async ({ sessionId }) =>
      loadProjectionSession(sessionId),
    onDynamicSessionLifecycle: () => () => ({ dispose() {} }),
    onDynamicConversationFrame: () => conversationFrames.event,
    subscribeSessionsIndexV4: async (params) => {
      await refreshSessions();
      const targetWs = params?.workspacePath || workspacePath;
      const id = crypto.randomUUID();
      const subscription = { id, ordinal: 0, workspacePath: targetWs };
      sessionsIndexSubscriptions.set(id, subscription);
      queueMicrotask(() => fireSessionsIndexSnapshot("initial", subscription));
      return {
        ack: {
          subscriptionId: id,
          mode: "snapshot",
          logEpoch: `goose-index:${targetWs}`,
        },
      };
    },
    resyncSessionsIndexV4: async (params) => {
      const sub = sessionsIndexSubscriptions.get(params.subscriptionId);
      if (!sub) {
        throw new Error("fault.subscription.notOwned");
      }
      await refreshSessions();
      queueMicrotask(() => fireSessionsIndexSnapshot("recovery", sub));
      return {
        ack: {
          subscriptionId: params.subscriptionId,
          mode: "snapshot",
          logEpoch: `goose-index:${sub.workspacePath ?? workspacePath}`,
        },
      };
    },
    unsubscribeSessionsIndexV4: async (params) => {
      sessionsIndexSubscriptions.delete(params.subscriptionId);
    },
    onDynamicSessionsIndexFrame: () => sessionsIndexFrames.event,
    onAgentRuntimeRestarted: runtimeRestarts.event,
    onAgentRuntimeLifecycle: runtimeLifecycle.event,
    getContextComposition: async () => null,
    getPluginMentionItems: async () => ({ supported: false as const }),
    conversationFileChangesV4: async () => ({
      files: 0, additions: 0, deletions: 0, items: [],
    }),
    hasActiveCuaOperationTurn: () => false,
    disposeWorkspace: async () => {},
    disposeAll: () => {
      disposed = true;
      for (const batch of streamBatches.values()) window.clearTimeout(batch.timer);
      streamBatches.clear();
      modelsSubscription?.dispose();
      return runtime.close();
    },
  };

  const extendedImplemented = implemented as Record<string, unknown>;
  extendedImplemented.getSkillReferenceCatalog = async () => ({
    authority: "workspace",
    skills: [],
  });
  extendedImplemented.getSubagentReferenceCatalog = async () => ({
    authority: "workspace",
    agents: [],
  });
  extendedImplemented.getCommandReferenceCatalog = async () => ({
    authority: "workspace",
    commands: [],
  });
  extendedImplemented.getMcpReferenceCatalog = async () => ({
    authority: "workspace",
    servers: [],
  });

  runtimeLifecycle.fire({
    workspacePath,
    workspaceKey: workspacePath,
    runtimeIdentity: {
      generation: 1,
      identity: `goose:${runtime.server.pid}`,
      workspaceKey: workspacePath,
      processId: runtime.server.pid,
    },
    state: "available",
  });

  return new Proxy(implemented as IZCodeAgentService, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver) as unknown;
      if (value !== undefined || typeof property !== "string") return value;
      if (/^onDynamic[A-Z]/.test(property))
        return () => () => ({ dispose() {} });
      if (/^on[A-Z]/.test(property)) return () => ({ dispose() {} });
      return async () => {
        throw new Error(`当前工作区暂不支持 ${property}`);
      };
    },
  });
}
