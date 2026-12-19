import { ipcService } from '@/services/IPCService';
import type {
  ChannelSessionType,
  ChannelStatus,
  ChannelType,
  GatewayBindingsConfig,
  GatewayChannelRuntimeState,
} from '@verdent/shared';
import { canonicalizeGatewayConversationId } from '@verdent/shared/utils';
import { makeAutoObservable, observable } from 'mobx';
import { appViewModel } from '../components/AppViewModel';
import { getGatewayConversationAccountId } from '../utils/parseGatewayHeader';

export const CHANNEL_STATUS_DOT_COLOR: Record<ChannelStatus, string> = {
  initial: 'bg-clear-400',
  connected: 'bg-status-success-success-v2',
  disconnected: 'bg-status-warning-warning-v2',
  needs_attention: 'bg-status-error-error-v2',
};

export interface PendingPairingChannel {
  /** Unique key: `${channelType}:${accountId}:${conversationPairingId}` */
  id: string;
  channelType: string;
  accountId: string;
  sessionType?: ChannelSessionType;
  code: string;
  sender: { id: string; displayName?: string };
  target: { id: string; displayName?: string };
  messagePreview: string;
  receivedAt: number;
}

const ALL_CHANNELS: GatewayChannelRuntimeState[] = [
  { type: 'slack', displayName: 'Slack', status: 'initial', running: false, updatedAt: '' },
  { type: 'telegram', displayName: 'Telegram', status: 'initial', running: false, updatedAt: '' },
  { type: 'feishu', displayName: 'Feishu', status: 'initial', running: false, updatedAt: '' },
  { type: 'discord', displayName: 'Discord', status: 'initial', running: false, updatedAt: '' },
];

function isSlackReconnectRequiredError(message: string): boolean {
  return (
    /\btoken_expired\b/i.test(message) ||
    /\binvalid_auth\b/i.test(message) ||
    /Slack authentication failed/i.test(message) ||
    /An API error occurred:\s*(token_expired|invalid_auth)/i.test(message)
  );
}

function isTelegramNetworkError(message: string): boolean {
  return (
    /instanceof AbortSignal/i.test(message) ||
    /Network request.*failed/i.test(message) ||
    /ECONNREFUSED|ETIMEDOUT|ENOTFOUND/i.test(message)
  );
}

export function getDisplayChannelError(
  state: GatewayChannelRuntimeState,
): string | null | undefined {
  if (!state.lastError) {
    return state.lastError;
  }

  if (state.type === 'slack' && isSlackReconnectRequiredError(state.lastError)) {
    return 'Slack connection expired. Reconnect the bot in Slack to continue.';
  }

  if (state.type === 'telegram' && isTelegramNetworkError(state.lastError)) {
    return 'Telegram connection failed. Check your network or proxy settings and try again.';
  }

  return state.lastError;
}

function shouldSuppressChannelError(state: GatewayChannelRuntimeState): boolean {
  return state.type === 'slack' && !!state.lastError && state.lastError.includes('missing_scope');
}

function normalizeChannelState(state: GatewayChannelRuntimeState): GatewayChannelRuntimeState {
  if (!shouldSuppressChannelError(state)) {
    return state;
  }

  return {
    ...state,
    lastError: null,
  };
}

function withDisplayChannelError(state: GatewayChannelRuntimeState): GatewayChannelRuntimeState {
  return {
    ...state,
    lastError: getDisplayChannelError(state) ?? null,
  };
}

function getChannelStateKey(type: string, accountId?: string | null): string {
  return `${type}:${accountId?.trim() || 'default'}`;
}

function mergeChannelStates(
  backendStates: GatewayChannelRuntimeState[],
): GatewayChannelRuntimeState[] {
  const stateMap = new Map(
    backendStates.map(state => [
      getChannelStateKey(state.type, state.accountId),
      withDisplayChannelError(normalizeChannelState(state)),
    ]),
  );
  const defaultStates = ALL_CHANNELS.map(
    channel => stateMap.get(getChannelStateKey(channel.type, channel.accountId)) ?? channel,
  );
  const defaultStateKeys = new Set(
    ALL_CHANNELS.map(state => getChannelStateKey(state.type, state.accountId)),
  );
  const accountStates = Array.from(stateMap.entries())
    .filter(([key]) => !defaultStateKeys.has(key))
    .map(([, state]) => state);

  return [...defaultStates, ...accountStates];
}

function shouldPreserveStableChannelState(
  current: GatewayChannelRuntimeState | undefined,
  next: GatewayChannelRuntimeState,
): boolean {
  if (!current) {
    return false;
  }

  const isBackendChannelPresent = next.updatedAt.length > 0;
  if (!isBackendChannelPresent || current.needsPairing !== next.needsPairing) {
    return false;
  }

  // Suppress restart transient states so UI doesn't jump back during gateway restarts.
  if (current.status !== 'initial' && next.status === 'initial' && next.running) {
    return true;
  }

  const isRunningRestartStopTransient =
    current.running &&
    (current.status === 'initial' || current.status === 'connected') &&
    next.status === 'disconnected' &&
    !next.running &&
    !next.lastError &&
    (next.reconnectAttempts ?? 0) === 0;

  return isRunningRestartStopTransient;
}

function mergeDisplayChannelStates(
  currentStates: GatewayChannelRuntimeState[],
  backendStates: GatewayChannelRuntimeState[],
): GatewayChannelRuntimeState[] {
  const nextStates = mergeChannelStates(backendStates);
  const currentStateMap = new Map(
    currentStates.map(state => [getChannelStateKey(state.type, state.accountId), state]),
  );
  return nextStates.map(nextState => {
    const currentState = currentStateMap.get(getChannelStateKey(nextState.type, nextState.accountId));
    if (shouldPreserveStableChannelState(currentState, nextState) && currentState) {
      return currentState;
    }
    return nextState;
  });
}

export class GatewayModel {
  channels: GatewayChannelRuntimeState[] = ALL_CHANNELS;
  bindingsConfig: GatewayBindingsConfig = {
    version: 1,
    managerBots: [],
    conversationBindings: [],
  };

  activeChannelType: ChannelType | null = null;
  openedChannelTypes: ChannelType[] = [];
  pairingModalOpen = false;
  pairingChannelType: ChannelType | null = null;

  pendingChatInput: string | null = null;
  showPairingAction = false;

  pendingPairingChannels: PendingPairingChannel[] = [];
  approvedPendingPairingIds: string[] = [];
  selectedPendingChannelId: string | null = null;
  private pendingChannelStates: GatewayChannelRuntimeState[] | null = null;
  private channelStateSyncTimer: number | null = null;
  private hasCompletedInitialChannelSync = false;

  /**
   * 检测到的新配对对话缓冲区，由 AppController 消费以触发
   * `waitAndSelectGatewayChannelByPairingId`。在 `applyChannelStates` 内填充，
   * 避免依赖 `gateway:channel-states-updated` 监听者的执行顺序。
   */
  private newlyPairedForAutoSelect: Array<{
    channelType: ChannelType;
    channelId: string;
    accountId: string;
  }> = [];

  constructor() {
    makeAutoObservable(this, {
      channels: observable.ref,
      bindingsConfig: observable.ref,
      activeChannelType: observable.ref,
      openedChannelTypes: observable.ref,
      pendingPairingChannels: observable.ref,
      approvedPendingPairingIds: observable.ref,
      selectedPendingChannelId: observable.ref,
    });
  }

  get isChannelStateReady(): boolean {
    return this.hasCompletedInitialChannelSync;
  }

  get activeChannel(): GatewayChannelRuntimeState | undefined {
    if (!this.activeChannelType) return undefined;
    return this.channels.find(ch => ch.type === this.activeChannelType);
  }

  get isChannelActive(): boolean {
    return this.activeChannelType !== null;
  }

  get openedChannels(): GatewayChannelRuntimeState[] {
    return this.openedChannelTypes
      .map(type => this.channels.find(ch => ch.type === type))
      .filter((ch): ch is GatewayChannelRuntimeState => ch !== undefined);
  }

  get hasConfiguredChannel(): boolean {
    return this.bindingsConfig.managerBots.some(binding => binding.status === 'active');
  }

  get aggregatedStatus(): ChannelStatus {
    if (this.channels.some(ch => ch.status === 'needs_attention')) return 'needs_attention';
    if (this.channels.some(ch => ch.status === 'connected' && ch.needsPairing))
      return 'needs_attention';
    if (this.channels.some(ch => ch.status === 'connected')) return 'connected';
    if (this.channels.some(ch => ch.status === 'disconnected')) return 'disconnected';
    return 'initial';
  }

  get selectedPendingChannel(): PendingPairingChannel | undefined {
    if (!this.selectedPendingChannelId) return undefined;
    return this.pendingPairingChannels.find(ch => ch.id === this.selectedPendingChannelId);
  }

  getChannel(type: ChannelType, accountId = 'default'): GatewayChannelRuntimeState | undefined {
    return this.channels.find(ch => ch.type === type && (ch.accountId ?? 'default') === accountId);
  }

  getChannelStatus(type: string, accountId = 'default'): ChannelStatus {
    return (
      this.channels.find(ch => ch.type === type && (ch.accountId ?? 'default') === accountId)
        ?.status ?? 'initial'
    );
  }

  selectChannel(type: ChannelType): void {
    if (!this.openedChannelTypes.includes(type)) {
      this.openedChannelTypes = [...this.openedChannelTypes, type];
    }
    this.activeChannelType = type;
  }

  updateChannelStatus(type: string, status: ChannelStatus): void {
    this.channels = this.channels.map(ch => (ch.type === type ? { ...ch, status } : ch));
  }

  clearChannelError(type: ChannelType): void {
    this.channels = this.channels.map(ch => (ch.type === type ? { ...ch, lastError: null } : ch));
  }

  resetChannelState(type: ChannelType): void {
    const initialState = ALL_CHANNELS.find(channel => channel.type === type);
    if (!initialState) {
      return;
    }

    if (this.channelStateSyncTimer !== null) {
      window.clearTimeout(this.channelStateSyncTimer);
      this.channelStateSyncTimer = null;
    }
    this.pendingChannelStates = null;
    this.hasCompletedInitialChannelSync = true;
    this.channels = this.channels.map(channel =>
      channel.type === type ? { ...initialState } : channel,
    );
  }

  resetAllChannels(): void {
    if (this.channelStateSyncTimer !== null) {
      window.clearTimeout(this.channelStateSyncTimer);
      this.channelStateSyncTimer = null;
    }
    this.pendingChannelStates = null;
    this.hasCompletedInitialChannelSync = false;
    this.channels = ALL_CHANNELS.map(ch => ({ ...ch }));
    this.bindingsConfig = {
      version: 1,
      managerBots: [],
      conversationBindings: [],
    };
    this.activeChannelType = null;
    this.openedChannelTypes = [];
    this.pairingModalOpen = false;
    this.pairingChannelType = null;
    this.pendingChatInput = null;
    this.showPairingAction = false;
    this.pendingPairingChannels = [];
    this.approvedPendingPairingIds = [];
    this.selectedPendingChannelId = null;
    this.newlyPairedForAutoSelect = [];
  }

  openPairing(type: ChannelType): void {
    this.pairingChannelType = type;
    this.pairingModalOpen = true;
  }

  closePairing(): void {
    this.pairingModalOpen = false;
    this.pairingChannelType = null;
  }

  async confirmPairing(code: string): Promise<void> {
    const type = this.pairingChannelType;
    this.pairingModalOpen = false;
    this.pairingChannelType = null;
    if (type) {
      try {
        await ipcService.gateway.pair(type, code);
        await this.refresh();
      } catch (err) {
        appViewModel.showErrorToast('Gateway pairing failed', err);
      }
    }
  }

  setPendingChatInput(text: string): void {
    this.pendingChatInput = text;
  }

  consumePendingChatInput(): string | null {
    const text = this.pendingChatInput;
    this.pendingChatInput = null;
    return text;
  }

  setShowPairingAction(show: boolean): void {
    this.showPairingAction = show;
  }

  addPendingPairing(
    data: Omit<PendingPairingChannel, 'id' | 'receivedAt'>,
  ): PendingPairingChannel {
    const pairingId = getPendingPairingConversationId(data);
    const id = `${data.channelType}:${data.accountId}:${pairingId}`;
    const nextChannel = { ...data, id, receivedAt: Date.now() };
    const existing = this.pendingPairingChannels.find(ch => ch.id === id);
    if (existing) {
      this.pendingPairingChannels = this.pendingPairingChannels.map(ch =>
        ch.id === id
          ? nextChannel
          : ch,
      );
    } else {
      this.pendingPairingChannels = [
        ...this.pendingPairingChannels,
        nextChannel,
      ];
    }
    return nextChannel;
  }

  removePendingPairing(id: string): void {
    this.pendingPairingChannels = this.pendingPairingChannels.filter(ch => ch.id !== id);
    this.approvedPendingPairingIds = this.approvedPendingPairingIds.filter(
      approvedId => approvedId !== id,
    );
    if (this.selectedPendingChannelId === id) {
      this.selectedPendingChannelId = null;
    }
  }

  markPendingPairingApproved(id: string): void {
    if (!this.pendingPairingChannels.some(channel => channel.id === id)) {
      return;
    }
    if (this.approvedPendingPairingIds.includes(id)) {
      return;
    }

    this.approvedPendingPairingIds = [...this.approvedPendingPairingIds, id];
  }

  isPendingPairingApproved(id: string): boolean {
    return this.approvedPendingPairingIds.includes(id);
  }

  completePendingPairing(channelType: ChannelType, pairingId: string): void {
    const remaining = this.pendingPairingChannels.filter(
      ch =>
        !(
          ch.channelType === channelType &&
          (ch.sender.id === pairingId || ch.target.id === pairingId || ch.id === pairingId)
        ),
    );
    if (remaining.length === this.pendingPairingChannels.length) {
      return;
    }

    this.pendingPairingChannels = remaining;
    const remainingIds = new Set(remaining.map(ch => ch.id));
    this.approvedPendingPairingIds = this.approvedPendingPairingIds.filter(id =>
      remainingIds.has(id),
    );
    if (
      this.selectedPendingChannelId &&
      !remaining.some(ch => ch.id === this.selectedPendingChannelId)
    ) {
      this.selectedPendingChannelId = null;
    }
  }

  clearPendingPairingsByChannel(channelType: string): void {
    const remaining = this.pendingPairingChannels.filter(ch => ch.channelType !== channelType);
    if (remaining.length === this.pendingPairingChannels.length) {
      return;
    }

    this.pendingPairingChannels = remaining;
    const remainingIds = new Set(remaining.map(ch => ch.id));
    this.approvedPendingPairingIds = this.approvedPendingPairingIds.filter(id =>
      remainingIds.has(id),
    );
    if (
      this.selectedPendingChannelId &&
      !remaining.some(ch => ch.id === this.selectedPendingChannelId)
    ) {
      this.selectedPendingChannelId = null;
    }
  }

  selectPendingChannel(id: string | null): void {
    this.selectedPendingChannelId = id;
  }

  async syncFromEvent(states: GatewayChannelRuntimeState[]): Promise<void> {
    this.syncChannelStates(states);
    this.bindingsConfig = (await ipcService.gateway.getBindingsConfig()) as GatewayBindingsConfig;
  }

  async refresh(): Promise<void> {
    const [states, bindingsConfig] = await Promise.all([
      ipcService.gateway.getChannelStates(),
      ipcService.gateway.getBindingsConfig(),
    ]);
    this.bindingsConfig = bindingsConfig as GatewayBindingsConfig;
    this.syncChannelStates(states as GatewayChannelRuntimeState[]);
  }

  async removeConversationBinding(bindingId: string): Promise<boolean> {
    const removed = await ipcService.gateway.removeConversationBinding(bindingId);
    await this.refresh();
    return Boolean(removed);
  }

  async disconnectManagerBot(botBindingId: string): Promise<boolean> {
    const removed = await ipcService.gateway.disconnectManagerBot(botBindingId);
    await this.refresh();
    return Boolean(removed);
  }

  hasActiveManagerBindings(managerSessionId: string): boolean {
    return (
      this.bindingsConfig.managerBots.some(
        binding => binding.status === 'active' && binding.managerSessionId === managerSessionId,
      ) ||
      this.bindingsConfig.conversationBindings.some(
        binding => binding.status === 'active' && binding.managerSessionId === managerSessionId,
      )
    );
  }

  wouldRemoveConversationBindingDeleteBot(bindingId: string): boolean {
    const binding = this.findActiveConversationBindingById(bindingId);
    if (!binding) return false;

    const activeConversationCount = this.bindingsConfig.conversationBindings.filter(
      item => item.status === 'active' && item.botBindingId === binding.botBindingId,
    ).length;
    return activeConversationCount <= 1;
  }

  wouldRemoveGatewayConversationDeleteBot(params: {
    bindingId?: string;
    channelType: string;
    accountId?: string;
    conversationId: string;
    channelId: string;
  }): boolean {
    const binding =
      (params.bindingId ? this.findActiveConversationBindingById(params.bindingId) : undefined) ??
      this.findActiveConversationBindingForConversation(params);
    return binding ? this.wouldRemoveConversationBindingDeleteBot(binding.id) : false;
  }

  async removeManagerBindings(managerSessionId: string): Promise<boolean> {
    const botBindingIds = this.bindingsConfig.managerBots
      .filter(binding => binding.status === 'active' && binding.managerSessionId === managerSessionId)
      .map(binding => binding.id);
    const botBindingIdSet = new Set(botBindingIds);
    const conversationBindingIds = this.bindingsConfig.conversationBindings
      .filter(
        binding =>
          binding.status === 'active' &&
          binding.managerSessionId === managerSessionId &&
          !botBindingIdSet.has(binding.botBindingId),
      )
      .map(binding => binding.id);

    let removed = false;
    for (const botBindingId of botBindingIds) {
      removed = Boolean(await ipcService.gateway.disconnectManagerBot(botBindingId)) || removed;
    }
    for (const conversationBindingId of conversationBindingIds) {
      removed = Boolean(await ipcService.gateway.removeConversationBinding(conversationBindingId)) || removed;
    }
    if (botBindingIds.length > 0 || conversationBindingIds.length > 0) {
      await this.refresh();
    }
    return removed;
  }

  async removeConversationBindingOrBot(bindingId: string): Promise<boolean> {
    const binding = this.findActiveConversationBindingById(bindingId);
    if (!binding) {
      return this.removeConversationBinding(bindingId);
    }

    if (this.wouldRemoveConversationBindingDeleteBot(bindingId)) {
      return this.disconnectManagerBot(binding.botBindingId);
    }
    return this.removeConversationBinding(bindingId);
  }

  private findActiveConversationBindingById(bindingId: string) {
    return this.bindingsConfig.conversationBindings.find(
      item => item.id === bindingId && item.status === 'active',
    );
  }

  private findActiveConversationBindingForConversation(params: {
    channelType: string;
    accountId?: string;
    conversationId: string;
    channelId: string;
  }) {
    const accountId = params.accountId?.trim() || getGatewayConversationAccountId(params.conversationId);
    const normalizedConversationId = canonicalizeGatewayConversationId(params.conversationId, {
      defaultAccountId: accountId,
    });
    const channelId = params.channelId.trim();
    return this.bindingsConfig.conversationBindings.find(binding => {
      if (binding.status !== 'active') return false;
      if (binding.channelType !== params.channelType) return false;
      if (binding.accountId !== accountId) return false;
      return (
        canonicalizeGatewayConversationId(binding.conversationId, {
          defaultAccountId: binding.accountId,
        }) === normalizedConversationId ||
        (channelId !== '' && binding.allowListId === channelId)
      );
    });
  }

  private syncChannelStates(states: GatewayChannelRuntimeState[]): void {
    if (this.hasCompletedInitialChannelSync) {
      this.applyChannelStates(states);
      return;
    }

    this.scheduleInitialChannelStateSync(states);
  }

  private applyChannelStates(states: GatewayChannelRuntimeState[]): void {
    // 仅在完成过首次同步之后识别"从 pending 变 paired"的配对；首次同步不做匹配，
    // 否则冷启动时已经存在的 paired 对话会被误判为新配对触发自动跳转。
    if (this.hasCompletedInitialChannelSync && this.pendingPairingChannels.length > 0) {
      const pairedIdsByRuntimeKey = new Map<string, Set<string>>();
      for (const state of states) {
        const key = getChannelStateKey(state.type, state.accountId);
        const ids = pairedIdsByRuntimeKey.get(key) ?? new Set<string>();
        for (const conv of state.pairedConversations ?? []) {
          ids.add(conv.channelId);
        }
        pairedIdsByRuntimeKey.set(key, ids);
      }

      // Snapshot before iteration: completePendingPairing mutates pendingPairingChannels.
      const pendingSnapshot = [...this.pendingPairingChannels];
      for (const pending of pendingSnapshot) {
        // PendingPairingChannel.channelType 字段定义为 string，但数据源头
        // （addPendingPairing 入参）实际就是 ChannelType，这里安全缩窄。
        const channelType = pending.channelType as ChannelType;
        const pairedIds = pairedIdsByRuntimeKey.get(
          getChannelStateKey(channelType, pending.accountId),
        );
        if (!pairedIds) continue;
        const matchedId = pairedIds.has(pending.sender.id)
          ? pending.sender.id
          : pairedIds.has(pending.target.id)
            ? pending.target.id
            : null;
        if (!matchedId) continue;
        this.newlyPairedForAutoSelect.push({
          channelType,
          channelId: matchedId,
          accountId: pending.accountId,
        });
      }
    }

    this.channels = mergeDisplayChannelStates(this.channels, states);
    this.hasCompletedInitialChannelSync = true;
  }

  /**
   * Drain any pending newly-paired conversations detected during channel-state
   * sync. AppController consumes this to trigger the navigation to the
   * matching gateway channel.
   */
  consumeNewlyPairedForAutoSelect(): Array<{
    channelType: ChannelType;
    channelId: string;
    accountId: string;
  }> {
    if (this.newlyPairedForAutoSelect.length === 0) return [];
    const out = this.newlyPairedForAutoSelect;
    this.newlyPairedForAutoSelect = [];
    return out;
  }

  private scheduleInitialChannelStateSync(states: GatewayChannelRuntimeState[]): void {
    this.pendingChannelStates = states;
    if (this.channelStateSyncTimer !== null) {
      window.clearTimeout(this.channelStateSyncTimer);
    }
    this.channelStateSyncTimer = window.setTimeout(() => {
      const nextStates = this.pendingChannelStates;
      this.pendingChannelStates = null;
      this.channelStateSyncTimer = null;
      if (!nextStates) {
        return;
      }
      // 首次同步走 applyChannelStates，该方法内部会在
      // hasCompletedInitialChannelSync=false 时跳过"新配对"匹配，避免冷启动
      // 时历史 paired 被误判。
      this.applyChannelStates(nextStates);
    }, 1000);
  }
}

function getPendingPairingConversationId(
  data: Pick<PendingPairingChannel, 'sessionType' | 'sender' | 'target'>,
): string {
  if (
    data.sessionType === 'group' ||
    data.sessionType === 'channel' ||
    data.sessionType === 'thread'
  ) {
    return data.target.id || data.sender.id;
  }
  return data.sender.id;
}
