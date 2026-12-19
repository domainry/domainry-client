import type { ActionType, ChatTurnData, StatusMessageCode, UserMessageBody } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';

import { appController } from '@/models/AppController';
import { isGatewayMessage, parseGatewayHeader } from '@/utils/parseGatewayHeader';
import { buildProjectTelemetryExt } from '@/utils/projectTelemetryExt';
import type { ModelSet } from '@/utils/telemetryUtils';
import {
  buildModelSet,
  buildPlanRules,
  buildSkills,
  buildSubagents,
  getAgentMode,
  getAgentSessionId,
  getAutoRoutingCandidatesForTurn,
  getLastUserMessage,
  getSimpleTelemetryExt,
  getTeamContextTelemetryExt,
  getThinkMode,
} from '@/utils/telemetryUtils';
import { getThinkModeFieldsFromMessage } from '@/utils/thinkModeTelemetry';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel, TelemetryContext } from '../../models/SessionModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { LogEntry } from '../../services/LogEntry';
import { telemetryService } from '../../services/TelemetryService';
import { isManagerWindow } from '../../utils/windowRuntime';
import { findFirstCommandInUserMessage } from './findChatData';

type UserMessageLike = Parameters<typeof buildSubagents>[0];

export type InputboxMenuSource = 'at' | 'plus';

export type InputboxMenuTargetKind = string;

type InputboxActionExtValue = string | number | boolean | ModelSet | undefined;

const CHAT_TELEMETRY_INPUT_MAX_CHARS = 4096;

const inputboxMenuTargetAliases: Record<string, string> = {
  fs: 'filefolder',
  task: 'pastchat',
  'pick-files': 'images',
};

const normalizeInputboxMenuTargetKind = (kind: InputboxMenuTargetKind): string => {
  return (
    inputboxMenuTargetAliases[kind] ?? kind.replace(/[^a-zA-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '')
  );
};

export interface InputboxActionTelemetryContext {
  from?: string;
  page?: string;
  session?: SessionModel;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
}

export type InputboxModelSwitchTarget =
  | 'inputbox_switch_model'
  | 'inputbox_switch_multiple_model'
  | 'inputbox_switch_eco_model'
  | 'inputbox_switch_auto';

export interface InputboxModelSetSource {
  modelTierSelection?: 'free' | 'eco' | 'prime';
  mode: UserMessageBody['mode'];
  agentModel: string;
  planModel: string;
  multiModel: boolean;
  selectedMultiModels: string[];
}

interface InputboxMenuTelemetryParams extends InputboxActionTelemetryContext {
  source: InputboxMenuSource;
}

interface InputboxMenuClickParams extends InputboxMenuTelemetryParams {
  kind: InputboxMenuTargetKind;
  concrete?: boolean;
}

const compactExt = (ext: Record<string, string | undefined>): Record<string, string> => {
  return Object.fromEntries(Object.entries(ext).filter(([, value]) => value)) as Record<
    string,
    string
  >;
};

const truncateChatTelemetryInput = (input: string): string => {
  if (input.length <= CHAT_TELEMETRY_INPUT_MAX_CHARS) return input;
  return `${input.slice(0, CHAT_TELEMETRY_INPUT_MAX_CHARS)}... [truncated ${
    input.length - CHAT_TELEMETRY_INPUT_MAX_CHARS
  } chars]`;
};

export const buildInputboxActionExt = ({
  session,
  project,
  workspace,
}: Pick<InputboxMenuTelemetryParams, 'session' | 'project' | 'workspace'>) => {
  return compactExt({
    session_id: session?.id,
    conversation_id: session ? getAgentSessionId(session) : undefined,
    workspace: workspace?.path ?? project?.path,
  });
};

const getInputboxTelemetryContext = ({
  session,
  from,
  page,
}: Pick<InputboxMenuTelemetryParams, 'session' | 'from' | 'page'>) => {
  const sessionContext = session?.getCurrentTelemetryContext();
  return compactExt({
    from: from ?? sessionContext?.from,
    page: page ?? sessionContext?.page,
  });
};

export const getInputboxMenuClickTarget = (
  source: InputboxMenuSource,
  kind: InputboxMenuTargetKind,
  concrete = false,
): string => {
  const targetKind = normalizeInputboxMenuTargetKind(kind);
  const suffix = targetKind === 'planmode_set' || !concrete ? targetKind : `${targetKind}_xx`;
  return `inputbox_${source}_${suffix}`;
};

const emitInputboxAction = (
  type: 'display' | 'click',
  target: string,
  ctx: InputboxActionTelemetryContext,
  extOverrides?: Record<string, InputboxActionExtValue>,
) => {
  try {
    const { from, page } = getInputboxTelemetryContext(ctx);
    const baseExt = buildInputboxActionExt(ctx);
    telemetryService.log(LogEntry.inputboxAction, {
      from,
      page,
      type,
      target,
      ext: extOverrides ? { ...baseExt, ...extOverrides } : baseExt,
    });
  } catch (error) {
    console.warn(`[Telemetry] Inputbox ${type} log failed:`, error);
  }
};

export const logInputboxDisplay = (
  target: string,
  ctx: InputboxActionTelemetryContext,
  extOverrides?: Record<string, InputboxActionExtValue>,
) => {
  emitInputboxAction('display', target, ctx, extOverrides);
};

export const logInputboxClick = (
  target: string,
  ctx: InputboxActionTelemetryContext,
  extOverrides?: Record<string, InputboxActionExtValue>,
) => {
  emitInputboxAction('click', target, ctx, extOverrides);
};

export const logInputboxModelSwitch = ({
  target,
  context,
  beforeModelSet,
  modelSet,
}: {
  target: InputboxModelSwitchTarget;
  context: InputboxActionTelemetryContext;
  beforeModelSet: ModelSet | undefined;
  modelSet: ModelSet | undefined;
}) => {
  logInputboxClick(target, context, {
    before_model_set: beforeModelSet,
    model_set: modelSet,
  });
};

export const buildInputboxModelSet = ({
  modelTierSelection,
  mode,
  agentModel,
  planModel,
  multiModel,
  selectedMultiModels,
}: InputboxModelSetSource): ModelSet | undefined => {
  const effectiveTier =
    modelTierSelection ?? (undefined);
  const message: UserMessageBody = {
    isFreeMode: effectiveTier === 'free',
    isEcoMode: effectiveTier === 'eco',
    isAutoMode: effectiveTier === 'prime',
    content: [],
    mode,
    agentModel,
    planModel,
    thinkLevel: 0,
  };

  return buildModelSet(
    message,
    multiModel,
    selectedMultiModels,
    undefined,
    undefined,
    undefined,
    { includeUsageTier: true },
  );
};

export const logInputboxMenuDisplay = (params: InputboxMenuTelemetryParams) => {
  emitInputboxAction('display', `inputbox_${params.source}`, params);
};

export const logInputboxMenuClick = (params: InputboxMenuClickParams) => {
  emitInputboxAction(
    'click',
    getInputboxMenuClickTarget(params.source, params.kind, params.concrete),
    params,
  );
};

export type PlanModeSource = 'manual' | 'auto';

export type PromptSource =
  | 'user'
  | 'channel_feishu'
  | 'channel_telegram'
  | 'channel_slack'
  | 'channel_whatsapp'
  | 'channel_discord'
  | 'worker'
  | 'scheduled_task'
  | 'manager'
  | 'other';

interface ChatExtParams {
  session?: SessionModel;
  sessionId?: string;
  conversationId?: string;
  message?: UserMessageLike;
  workspace: WorkspaceModel | undefined;
  project: ProjectModel | undefined;
  promptSourceOverride?: PromptSource;
  hasSteerOverride?: boolean;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}

const buildChatExt = async ({
  session,
  sessionId,
  conversationId,
  message,
  workspace,
  project,
  promptSourceOverride,
  hasSteerOverride,
  autoRoutingCandidates: autoRoutingCandidatesOverride,
  resolvedModel,
  planModeSourceOverride,
}: ChatExtParams) => {
  const effectiveMessage = message ?? (session ? getLastUserMessage(session) : undefined);
  const autoRoutingCandidates =
    autoRoutingCandidatesOverride ?? getAutoRoutingCandidatesForTurn(session, effectiveMessage);
  const inputText = effectiveMessage ? messageSerializer.userMessageToText(effectiveMessage) : '';
  const isMultiModelSubTask = session?.parentSessionId;
  const multiModelAllKeys = isMultiModelSubTask
    ? project?.multiModelGroups.get(session.parentSessionId!)?.items.map(i => i.modelKey)
    : undefined;
  const effectiveConversationId =
    conversationId ?? (session ? (getAgentSessionId(session) ?? '') : undefined);
  // Snapshot prompt_source synchronously *before* any await below. Otherwise
  // a concurrent `clearTelemetryRun()` (e.g. fired by the same status=completed
  // tick from AppViewModel) can null out `runTelemetryContext` while we are
  // suspended on `buildSubagents`/`buildSkills`, and the fallback will read
  // the wrong source (worker sessions then incorrectly resolve to 'manager').
  const promptSource =
    promptSourceOverride ??
    (session?.getCurrentTelemetryContext() as { promptSource?: string } | undefined)
      ?.promptSource ??
    getPromptSource(session, effectiveMessage);
  return {
    session_id: sessionId ?? session?.id,
    ...getTeamContextTelemetryExt(),
    parent_session_id: session?.parentSessionId ?? undefined,
    conversation_id: effectiveConversationId,
    workspace: workspace?.path ?? project?.path,
    input: truncateChatTelemetryInput(inputText),
    model: 'manual',
    commands: findFirstCommandInUserMessage(effectiveMessage)?.command,
    think_mode: getThinkMode(effectiveMessage),
    ...getThinkModeFieldsFromMessage(effectiveMessage),
    plan_mode: effectiveMessage?.mode === 'plan' ? 1 : 0,
    ...(planModeSourceOverride ? { plan_mode_source: planModeSourceOverride } : {}),
    subagents: await buildSubagents(effectiveMessage),
    skills: await buildSkills(effectiveMessage),
    model_set: buildModelSet(
      effectiveMessage,
      !!isMultiModelSubTask,
      multiModelAllKeys,
      undefined,
      autoRoutingCandidates,
      resolvedModel,
      { includeUsageTier: true },
    ),
    agent_mode: getAgentMode(effectiveMessage?.mode),
    plan_rules: buildPlanRules(effectiveMessage),
    workspace_mode: workspace?.type ?? 'base',
    project_mode: project?.type === 'remote' ? 'remote' : 'local',
    project_id: project?.id,
    project_path: project?.path,
    ...buildProjectTelemetryExt(project),
    auto_codereview: appController.settings?.autoGenerateCodeReview ?? false,
    workspace_id: workspace?.id,
    enable_smart_suggestions: appController.settings?.smartSuggestionsEnabled ?? true,
    usage: session?.lastUsage,
    channels: getChannelsForTelemetry(session, effectiveMessage, inputText),
    manager_session_id: appController.managerSession.session?.id ?? '',
    prompt_source: promptSource,
    is_exist_steer: (hasSteerOverride ?? session?.hasCurrentTurnSteer()) ? 1 : 0,
  };
};

export type InputSendSource =
  | 'keyboard'
  | 'button'
  | 'suggestion'
  | 'queue'
  | 'steer'
  | 'queue_auto'
  | 'retry'
  | 'ai_resolve'
  | 'draft'
  | 'compact'
  | 'manager_send'
  | 'worker_notify'
  | 'channel_send'
  | 'automation_send'
  | 'design_use_style'
  | 'design_build'
  | 'design_regenerate'
  | 'submit_clarify'
  | 'submit_plan';

export const getInputSendTarget = (source: InputSendSource): string => {
  switch (source) {
    case 'keyboard':
      return 'inputbox_keyboard_send';
    case 'queue_auto':
      return 'inputbox_queue_send';
    case 'steer':
      return 'inputbox_steer_send';
    case 'retry':
      return 'inputbox_retry';
    case 'ai_resolve':
      return 'inputbox_ai_resolve';
    case 'draft':
      return 'inputbox_draft_send';
    case 'compact':
      return 'inputbox_compact';
    case 'manager_send':
      return 'manager_send';
    case 'worker_notify':
      return 'inputbox_worker_notify';
    case 'channel_send':
      return 'channel_send';
    case 'automation_send':
      return 'automation_send';
    case 'design_use_style':
      return 'design_use_style';
    case 'design_build':
      return 'design_build';
    case 'design_regenerate':
      return 'design_regenerate';
    case 'submit_clarify':
      return 'clarification_submit';
    case 'submit_plan':
      return 'plan_build';
    default:
      return 'inputbox_send';
  }
};

const isManagerSession = (session?: SessionModel): boolean => {
  return session?.id != null && session.id === appController.managerSession.session?.id;
};

const KNOWN_GATEWAY_CHANNELS = ['telegram', 'feishu', 'slack', 'whatsapp', 'discord'] as const;
type KnownGatewayChannel = (typeof KNOWN_GATEWAY_CHANNELS)[number];

const normalizeGatewayChannel = (value?: string): KnownGatewayChannel | undefined => {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  return (KNOWN_GATEWAY_CHANNELS as readonly string[]).includes(normalized)
    ? (normalized as KnownGatewayChannel)
    : undefined;
};

// 从用户消息体本身提取 channelType（Gateway header）。
// 这是用户从 feishu/slack/telegram 直接发起会话时的 ground truth；UI 内置发送
// 通常不再带 Gateway header，因此该路径主要用于入站消息的统计归因。
const getGatewayChannelFromText = (text?: string): KnownGatewayChannel | undefined => {
  if (!text) return undefined;
  try {
    const header = parseGatewayHeader(text);
    return normalizeGatewayChannel(header?.channelType);
  } catch {
    return undefined;
  }
};

const getChannelsForTelemetry = (
  session?: SessionModel,
  message?: UserMessageLike,
  messageText?: string,
): string | undefined => {
  if (!isManagerSession(session)) return undefined;
  // 1) Prefer Gateway header on the actual message body.
  const text =
    messageText ??
    (() => {
      const msg = message ?? (session ? getLastUserMessage(session) : undefined);
      return msg ? messageSerializer.userMessageToText(msg) : undefined;
    })();
  const fromMessage = getGatewayChannelFromText(text);
  if (fromMessage) return fromMessage;
  // 2) Fallback to the UI-selected channel (rarely reached in practice).
  const fromUi = normalizeGatewayChannel(
    appController.managerSession.selectedGatewayChannel?.channelType,
  );
  if (fromUi) return fromUi;
  // 3) Otherwise it is a plain manager session.
  return 'manager';
};

const getPromptSource = (
  session: SessionModel | undefined,
  message?: UserMessageLike,
): PromptSource => {
  if (isManagerSession(session)) {
    // 内部触发：通过 notification 类型判断（当前前端手动发消息不会带 notification，
    // 此分支为 future-proof，实际 worker/cron 场景走 promptSourceOverride）
    const notificationType = message?.notification?.type;
    if (notificationType === 'task') return 'worker';
    if (notificationType === 'cron') return 'scheduled_task';
    // 用户/渠道触发：通过 channel 判断（优先看消息体，再看 UI 选中）
    const channel = getChannelsForTelemetry(session, message);
    switch (channel) {
      case 'feishu':
        return 'channel_feishu';
      case 'telegram':
        return 'channel_telegram';
      case 'slack':
        return 'channel_slack';
      case 'whatsapp':
        return 'channel_whatsapp';
      case 'discord':
        return 'channel_discord';
      case 'manager':
        return 'user';
      default:
        return 'other';
    }
  }
  // Worker session
  return session?.orchestratorSessionId ? 'manager' : 'user';
};

export const getPromptSourceForMessage = getPromptSource;
export const isGatewayInputMessage = (message?: UserMessageLike): boolean => {
  if (!message) return false;
  return isGatewayMessage(messageSerializer.userMessageToText(message));
};

const getTelemetryContext = (session?: SessionModel): TelemetryContext => {
  return (
    session?.getCurrentTelemetryContext() ?? {
      from: isManagerWindow() ? 'manager' : 'home',
      page: session?.id === appController.managerSession.session?.id ? 'manager' : 'chat',
    }
  );
};

const getSessionFromPage = (session: SessionModel): TelemetryContext => {
  return getTelemetryContext(session);
};

export const buildChatTelemetryExt = buildChatExt;
export const getChatTelemetryContext = getTelemetryContext;

export const resolveProjectForSession = (
  session: SessionModel,
): { project: ProjectModel; workspace: WorkspaceModel | undefined } | null => {
  let project = appController.getProject(session.projectId);
  let workspace = project?.findWorkspaceBySessionId(session.id);
  if (!project) {
    const mgr = appController.managerSession;
    if (mgr.project?.id === session.projectId) {
      project = mgr.project;
      workspace = project.findWorkspaceBySessionId(session.id);
    }
  }
  return project ? { project, workspace } : null;
};

export const logInputSend = async (
  session: SessionModel,
  message: UserMessageLike | undefined,
  source: InputSendSource,
  page = 'chat',
  promptSourceOverride?: PromptSource,
  alsoSendToChat?: number,
  isQuoteSend?: number,
  conversationIdOverride?: string,
  fromOverride?: string,
  autoRoutingCandidates?: string[],
) => {
  try {
    const resolved = resolveProjectForSession(session);
    const project = resolved?.project;
    const workspace = resolved?.workspace;
    const ext = await buildChatExt({
      session,
      message,
      workspace,
      project,
      promptSourceOverride,
      conversationId: conversationIdOverride,
      hasSteerOverride: source === 'steer' ? true : undefined,
      autoRoutingCandidates,
    });
    const replyExt =
      page === 'reply'
        ? {
            ...ext,
            also_send_to_chat: alsoSendToChat ?? 0,
            is_quote_send: isQuoteSend ?? 0,
          }
        : ext;
    telemetryService.log(LogEntry.chatbox, {
      from: fromOverride ?? getTelemetryContext(session).from,
      page,
      type: 'click',
      target: getInputSendTarget(source),
      ext: replyExt,
    });
  } catch (error) {
    console.warn('[Telemetry] Input send log failed:', error);
  }
};

export interface ChatDurationLogParams {
  session: SessionModel;
  workspace: WorkspaceModel | undefined;
  project: ProjectModel;
  userMessageType: 'input' | 'control' | undefined;
  controlAction?: ActionType;
  userMessageTimestamp?: number;
  status: 'pending' | 'running' | 'completed' | 'error';
  statusCode?: string;
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  hasSteerOverride?: boolean;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}

type ChatDurationTarget =
  | 'input_success'
  | 'input_stop'
  | 'input_error'
  | 'interact_success'
  | 'interact_stop'
  | 'interact_error'
  | 'codereview_success'
  | 'codereview_stop'
  | 'codereview_error'
  | 'codereviewfix_success'
  | 'codereviewfix_stop'
  | 'codereviewfix_error';

type FirstTokenTarget =
  | 'input_first_token'
  | 'interact_first_token'
  | 'codereview_first_token'
  | 'codereviewfix_first_token';

const mapToStatusMessageCode = (
  status: 'pending' | 'running' | 'completed' | 'error',
  statusCode?: string,
): StatusMessageCode => {
  if (statusCode === 'stop') return 'stop';
  if (status === 'completed' || status === 'pending') return 'success';
  if (status === 'error') return 'UNKNOWN_ERROR';
  return 'success';
};

const controlActionPrefixMap: Partial<Record<ActionType, string>> = {
  submit_code_review: 'codereviewfix',
};

const getControlPrefix = (controlAction?: ActionType): string | undefined => {
  return controlAction ? controlActionPrefixMap[controlAction] : undefined;
};

const getChatDurationTarget = (
  userMessageType: 'input' | 'control' | undefined,
  statusCode: StatusMessageCode,
  controlAction?: ActionType,
): ChatDurationTarget | null => {
  const prefix =
    (userMessageType === 'control' && getControlPrefix(controlAction)) ||
    (userMessageType === 'control' ? 'interact' : 'input');

  if (statusCode === 'success') {
    return `${prefix}_success` as ChatDurationTarget;
  }
  if (statusCode === 'stop') {
    return `${prefix}_stop` as ChatDurationTarget;
  }
  return `${prefix}_error` as ChatDurationTarget;
};

const getFirstTokenTarget = (
  userMessageType: 'input' | 'control' | undefined,
  controlAction?: ActionType,
): FirstTokenTarget => {
  const prefix =
    (userMessageType === 'control' && getControlPrefix(controlAction)) ||
    (userMessageType === 'control' ? 'interact' : 'input');
  return `${prefix}_first_token` as FirstTokenTarget;
};

const logFirstTokenDurationByType = async ({
  session,
  workspace,
  project,
  type,
  durationMicroseconds,
  target,
  startTime,
  endTime,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  autoRoutingCandidates,
  resolvedModel,
  planModeSourceOverride,
}: {
  session: SessionModel;
  workspace: WorkspaceModel | undefined;
  project: ProjectModel;
  type:
    | 'first_token_duration'
    | 'first_token_duration_fe_send'
    | 'first_token_duration_fe_receive'
    | 'first_token_duration_fe_process';
  durationMicroseconds: number;
  target?: FirstTokenTarget;
  startTime?: number;
  endTime?: number;
  /**
   * Optional explicit user message. Caller should pass this whenever the
   * source already has it (e.g. `session:before-send` payload), because
   * `getLastUserMessage(session)` may not yet contain the new turn when the
   * first-token event fires (race between `session:before-send` IPC and
   * `chatTurns` insertion). Without it `input` ends up as empty string.
   */
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}) => {
  const ext = await buildChatExt({
    session,
    workspace,
    project,
    message,
    promptSourceOverride,
    conversationId: conversationIdOverride,
    autoRoutingCandidates,
    resolvedModel,
    planModeSourceOverride,
  });
  const telemetryContext = getSessionFromPage(session);
  const action: Record<string, unknown> = {
    from: fromOverride ?? telemetryContext.from,
    page: pageOverride ?? telemetryContext.page,
    type,
    duration: Math.max(0, durationMicroseconds),
    ext: {
      ...ext,
      ...(startTime && Number.isFinite(startTime) && startTime > 0
        ? { start_time: startTime }
        : {}),
      ...(endTime && Number.isFinite(endTime) && endTime > 0 ? { end_time: endTime } : {}),
    },
  };
  if (target) action.target = target;

  telemetryService.log(
    LogEntry.chatDuration,
    action as unknown as Parameters<typeof telemetryService.log>[1],
  );
};

export const logChatDuration = async ({
  session,
  workspace,
  project,
  userMessageType,
  controlAction,
  userMessageTimestamp,
  status,
  statusCode,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  hasSteerOverride,
  autoRoutingCandidates,
  resolvedModel,
  planModeSourceOverride,
}: ChatDurationLogParams) => {
  const startTime =
    userMessageTimestamp ??
    (session.runStartedAt ? new Date(session.runStartedAt).getTime() : null);
  if (!startTime) return;

  const endTime = Date.now();
  // Duration in microseconds (backend expectation for chat duration)
  const durationMicroseconds = (endTime - startTime) * 1000;

  const mappedStatusCode = mapToStatusMessageCode(status, statusCode);
  const target = getChatDurationTarget(userMessageType, mappedStatusCode, controlAction);

  if (!target) return;

  const telemetryContext = getSessionFromPage(session);
  telemetryService.log(LogEntry.chatDuration, {
    from: fromOverride ?? telemetryContext.from,
    page: pageOverride ?? telemetryContext.page,
    type: 'duration',
    target,
    duration: durationMicroseconds,
    ext: await buildChatExt({
      session,
      workspace,
      project,
      message,
      promptSourceOverride,
      conversationId: conversationIdOverride,
      hasSteerOverride,
      autoRoutingCandidates,
      resolvedModel,
      planModeSourceOverride,
    }),
  });
};

export interface ChatboxStopLogParams {
  session: SessionModel;
  project: ProjectModel;
  workspace: WorkspaceModel | undefined;
  page?: string;
}

export const logChatboxStop = async ({
  session,
  project,
  workspace,
  page = 'chat',
}: ChatboxStopLogParams) => {
  try {
    telemetryService.log(LogEntry.chatbox, {
      from: getTelemetryContext(session).from,
      page,
      type: 'click',
      target: 'inputbox_stop',
      ext: await buildChatExt({ session, workspace, project }),
    });
  } catch (error) {
    console.warn('Chatbox stop telemetry error:', error);
  }
};

export interface FirstTokenPerformanceLogParams {
  session: SessionModel;
  workspace: WorkspaceModel | undefined;
  project: ProjectModel;
  userMessageTimestamp: number;
  firstTokenTimestamp: number;
  userMessageType: 'input' | 'control' | undefined;
  controlAction?: ActionType;
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}

const logFirstTokenPerformance = async ({
  session,
  workspace,
  project,
  userMessageTimestamp,
  firstTokenTimestamp,
  userMessageType,
  controlAction,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  autoRoutingCandidates,
  resolvedModel,
  planModeSourceOverride,
}: FirstTokenPerformanceLogParams) => {
  const durationMicroseconds = (firstTokenTimestamp - userMessageTimestamp) * 1000;
  void logFirstTokenDurationByType({
    session,
    workspace,
    project,
    type: 'first_token_duration',
    target: getFirstTokenTarget(userMessageType, controlAction),
    durationMicroseconds,
    startTime: userMessageTimestamp,
    endTime: firstTokenTimestamp,
    message,
    promptSourceOverride,
    conversationIdOverride,
    fromOverride,
    pageOverride,
    autoRoutingCandidates,
    resolvedModel,
    planModeSourceOverride,
  });
};

export const logFirstTokenFeReceive = ({
  session,
  mainReceivedAt,
  renderAt,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  autoRoutingCandidates,
  resolvedModel,
  planModeSourceOverride,
}: {
  session: SessionModel;
  mainReceivedAt: number;
  renderAt: number;
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}) => {
  try {
    const resolved = resolveProjectForSession(session);
    if (!resolved) return;
    const durationMicroseconds = (renderAt - mainReceivedAt) * 1000;

    void logFirstTokenDurationByType({
      session,
      workspace: resolved.workspace,
      project: resolved.project,
      type: 'first_token_duration_fe_receive',
      target: getFirstTokenTarget(
        session.lastTurn?.userMessageType,
        session.lastTurn?.controlAction,
      ),
      durationMicroseconds,
      startTime: mainReceivedAt,
      endTime: renderAt,
      message,
      promptSourceOverride,
      conversationIdOverride,
      fromOverride,
      pageOverride,
      autoRoutingCandidates,
      resolvedModel,
      planModeSourceOverride,
    });
  } catch (error) {
    console.warn('[Telemetry] First token fe receive log failed:', error);
  }
};

export const logFirstTokenFeProcess = ({
  session,
  mainSendTimestamp,
  mainReceivedAt,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  autoRoutingCandidates,
  resolvedModel,
  planModeSourceOverride,
}: {
  session: SessionModel;
  mainSendTimestamp: number;
  mainReceivedAt: number;
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  autoRoutingCandidates?: string[];
  resolvedModel?: string;
  planModeSourceOverride?: PlanModeSource;
}) => {
  try {
    const resolved = resolveProjectForSession(session);
    if (!resolved) return;
    const durationMicroseconds = Math.max(0, mainReceivedAt - mainSendTimestamp) * 1000;

    void logFirstTokenDurationByType({
      session,
      workspace: resolved.workspace,
      project: resolved.project,
      type: 'first_token_duration_fe_process',
      target: getFirstTokenTarget(
        session.lastTurn?.userMessageType,
        session.lastTurn?.controlAction,
      ),
      durationMicroseconds,
      startTime: mainSendTimestamp,
      endTime: mainReceivedAt,
      message,
      promptSourceOverride,
      conversationIdOverride,
      fromOverride,
      pageOverride,
      autoRoutingCandidates,
      resolvedModel,
      planModeSourceOverride,
    });
  } catch (error) {
    console.warn('[Telemetry] First token fe process log failed:', error);
  }
};

export const logFirstTokenFeSend = ({
  session,
  startTimestamp,
  mainSendTimestamp,
  message,
  promptSourceOverride,
  conversationIdOverride,
  fromOverride,
  pageOverride,
  autoRoutingCandidates,
  planModeSourceOverride,
}: {
  session: SessionModel;
  startTimestamp: number;
  mainSendTimestamp: number;
  /**
   * Carry the user message from the IPC payload so `input` is not empty when
   * `chatTurns` has not yet been updated with this turn (manager-dispatched
   * worker tasks hit this race frequently).
   */
  message?: UserMessageLike;
  promptSourceOverride?: PromptSource;
  conversationIdOverride?: string;
  fromOverride?: string;
  pageOverride?: string;
  autoRoutingCandidates?: string[];
  planModeSourceOverride?: PlanModeSource;
}) => {
  try {
    const resolved = resolveProjectForSession(session);
    if (!resolved) return;
    const durationMicroseconds = Math.max(0, mainSendTimestamp - startTimestamp) * 1000;

    void logFirstTokenDurationByType({
      session,
      workspace: resolved.workspace,
      project: resolved.project,
      type: 'first_token_duration_fe_send',
      target: getFirstTokenTarget(
        session.lastTurn?.userMessageType,
        session.lastTurn?.controlAction,
      ),
      durationMicroseconds,
      startTime: startTimestamp,
      endTime: mainSendTimestamp,
      message,
      promptSourceOverride,
      conversationIdOverride,
      fromOverride,
      pageOverride,
      autoRoutingCandidates,
      planModeSourceOverride,
    });
  } catch (error) {
    console.warn('[Telemetry] First token fe send log failed:', error);
  }
};

export const tryLogFirstTokenPerformance = (
  session: SessionModel,
  lastTurn: ChatTurnData,
  renderAt?: number,
  overrides?: {
    message?: UserMessageLike;
    promptSourceOverride?: PromptSource;
    conversationIdOverride?: string;
    fromOverride?: string;
    pageOverride?: string;
    autoRoutingCandidates?: string[];
    resolvedModel?: string;
    planModeSourceOverride?: PlanModeSource;
  },
) => {
  try {
    if (!lastTurn.userMessageTimestamp) return;

    const firstTokenTimestamp = renderAt ?? Date.now();
    const resolved = resolveProjectForSession(session);
    if (!resolved) return;

    logFirstTokenPerformance({
      session,
      workspace: resolved.workspace,
      project: resolved.project,
      userMessageTimestamp: lastTurn.userMessageTimestamp,
      firstTokenTimestamp,
      userMessageType: lastTurn.userMessageType,
      controlAction: lastTurn.controlAction,
      message: overrides?.message,
      promptSourceOverride: overrides?.promptSourceOverride,
      conversationIdOverride: overrides?.conversationIdOverride,
      fromOverride: overrides?.fromOverride,
      pageOverride: overrides?.pageOverride,
      autoRoutingCandidates: overrides?.autoRoutingCandidates,
      resolvedModel: overrides?.resolvedModel,
      planModeSourceOverride: overrides?.planModeSourceOverride,
    });
  } catch (error) {
    console.warn('[Telemetry] First token performance log failed:', error);
  }
};

export const logSwitchMultiModel = ({ page = 'chat' }: { page?: string }) => {
  try {
    telemetryService.log(LogEntry.chatbox, {
      from: 'home',
      page,
      type: 'click',
      target: 'inputbox_switch_multiple_model',
      ext: getSimpleTelemetryExt(),
    });
  } catch (error) {
    console.warn('[Telemetry] Switch multi model log failed:', error);
  }
};

export const logChatDragToMove = () => {
  try {
    telemetryService.log(LogEntry.workspacePanel, {
      from: 'home',
      page: 'chat',
      type: 'click',
      target: 'drag_to_move',
    });
  } catch (error) {
    console.warn('[Telemetry] Chat drag to move log failed:', error);
  }
};
