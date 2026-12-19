import { getContextScopedAgentModels } from '../../utils/modelLookup';
import type { AttachedImage } from '@verdent/app-shared-ui';
import type { AgentModel } from '@verdent/main/types';
import type { UsedPlanRule, UserMessageBlock, UserMessageBody } from '@verdent/shared';
import {
  AUTO_ROUTING_MODES,
  buildAutoModelKey,
  isAutoModelKey,
  parseAutoModelKey,
} from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';
import { appController } from '../../models/AppController';
import {
  isExternalAgentModelKey,
  normalizeChatboxStateForExternalAgentModel,
} from '../../utils/externalAgentModel';
import {
  hasEffortCapability,
  resolveModelCapabilitySelection,
  resolveModelRequestOptions,
  shouldShowThinkingToggle,
} from '../../utils/modelCapabilityOptions';
import {
  loadModelCapabilitySelection,
  type StoredModelCapabilitySelection,
  subscribeModelCapabilitySelection,
} from '../../utils/modelCapabilitySelectionStorage';
import {
  getDefaultSelection,
  hasUserConfiguredModelSelection,
  loadModelSelection,
  type ModelSelectionData,
  type PresetSelectionData,
  type SingleSelectionData,
  saveModelSelection,
} from '../../utils/modelSelectionStorage';
import { safeGetStorage, safeRemoveStorage, safeSetStorage } from '../../utils/storage';
import {
  getAvailableTeamApiKeyModelKeys,
  getTeamApiKeyAgentModels,
  getTeamApiKeyProvidersForContext,
} from '../../utils/teamApiKeyModels';
import {
  clampThinkLevelToLevels,
  ensureCompatibleThinkLevel,
  getDefaultThinkLevel,
  getEffectiveReasoningLevels,
} from '../../utils/thinkLevel';
import type { ChatboxController } from './ChatboxController';
import type { PlanModeSource } from './logChatbox';

export type ChatMode = 'plan' | 'normal' | 'manager' | 'longrun';
export type ModelTierSelection = 'free' | 'eco' | 'prime';

interface ChatboxSyncPayload {
  syncKey?: string;
  mode?: ChatMode;
  planModeSource?: PlanModeSource;
  selection?: ModelSelectionData;
  modelTierSelection?: ModelTierSelection;
  designMode?: boolean;
  designModeStorageKey?: string;
}

function findPreferredModelByKeyForChatbox(modelKey: string) {
  const matchedModels = (appController.agentModels ?? []).filter(model => model.key === modelKey);
  if (!matchedModels.length) {
    return findPreferredModelByKeyForChatboxFromModels(
      getTeamApiKeyAgentModels(
        appController.teamApiKeyProviders,
        appController.user.currentContext,
      ),
      modelKey,
      false,
    );
  }

  return findPreferredModelByKeyForChatboxFromModels(
    matchedModels,
    modelKey,
    false,
  );
}

function findPreferredModelByKeyForChatboxFromModels(
  models: AgentModel[],
  modelKey: string,
  preferEco: boolean,
) {
  const matchedModels = models.filter(model => model.key === modelKey);
  if (preferEco) {
    return (
      matchedModels.find(model => model.isEcoModel === true) ??
      matchedModels.find(model => model.isEcoModel !== true) ??
      matchedModels[0]
    );
  }

  return (
    matchedModels.find(model => model.isEcoModel !== true) ??
    matchedModels.find(model => model.isEcoModel === true) ??
    matchedModels[0]
  );
}

// Cross-window sync via BroadcastChannel (same pattern as PersonalizationStore)
const CHATBOX_SYNC_CHANNEL_NAME = 'chatbox-data-sync';
const DESIGN_MODE_STORAGE_KEY = 'verdent:chatbox-design-mode:worker';
const MODEL_TIER_SELECTION_STORAGE_KEY = 'verdent:model-tier-selection';
const chatboxSyncChannel = new BroadcastChannel(CHATBOX_SYNC_CHANNEL_NAME);
const chatboxSyncRegistry = new Set<ChatboxData>();

function applyDesignModeSync(syncStorageKey: string, value: boolean) {
  for (const instance of chatboxSyncRegistry) {
    if (instance.designModeSyncStorageKey !== syncStorageKey) continue;
    runInAction(() => {
      instance.designMode = value;
      if (value && instance.planMode) {
        instance.mode = 'normal';
        instance.planModeSource = undefined;
      }
    });
  }
}

chatboxSyncChannel.onmessage = (event: MessageEvent<ChatboxSyncPayload>) => {
  const {
    syncKey,
    mode,
    planModeSource,
    selection,
    modelTierSelection,
    designMode,
    designModeStorageKey,
  } = event.data;

  if (designMode !== undefined && designModeStorageKey) {
    applyDesignModeSync(designModeStorageKey, designMode);
    return;
  }

  if (!syncKey || !mode || !selection) return;

  for (const instance of chatboxSyncRegistry) {
    if (instance.syncKey !== syncKey) continue;
    runInAction(() => {
      instance._receivingSync = true;
      instance.mode = mode;
      instance.planModeSource = mode === 'plan' ? planModeSource : undefined;
      instance.setSelection(selection);
      if (modelTierSelection) {
        instance.selectModelTier(modelTierSelection);
      }
      instance._receivingSync = false;
    });
  }
};

export interface ChatboxDataOptions {
  designModeStorageKey?: string;
  defaultDesignMode?: boolean;
  designModeSyncStorageKey?: string;
  defaultPresetId?: string | (() => string);
  forceDefaultForUnconfiguredSelection?: boolean;
  ignorePersistedManualSelection?: boolean;
  deferSelectionLoad?: () => boolean;
}

declare global {
  interface Window {
    praxisPrepareQueuedCli?: (sessionId: string, message: UserMessageBody) => UserMessageBody;
    praxisCliUnavailableReason?: (key: string) => string | undefined;
  }
}

// Deck drains background queues outside SessionModel.sendMessage. Recheck
// against the originating session only, even when a different tab is active.
window.praxisPrepareQueuedCli = (sessionId, message) => {
  if (!message.agentModel || !message.cliOptions) throw Error('请确认排队消息的客户端和权限');
  let prepared = message;
  let found = false;
  for (const data of chatboxSyncRegistry) {
    if (data.sessionId !== sessionId || data.syncKey !== sessionId) continue;
    found = true;
    prepared = data.prepareCliMessage(prepared, 'queue_auto');
  }
  if (found) return prepared;
  // The composer may have been disposed while waiting. Do not retain
  // unattended write access or automatic approval in that case.
  const cliOptions = { ...message.cliOptions };
  if (message.agentModel === 'codex/default') cliOptions.approvalMode = 'ask';
  else cliOptions.readOnly = true;
  return { ...message, cliOptions };
};

export class ChatboxData {
  sessionId?: string;
  cliModels = new Map<string, string>();
  cliEfforts = new Map<string, string>();
  cliReadOnly = false;
  codexApproval: 'ask' | 'auto' | 'full' = 'ask';
  setCodexApproval(mode: 'ask' | 'auto' | 'full') {
    this.codexApproval = mode;
    this.saveCliOptions();
  }
  restoreCloudCodex(model: string | null, effort: string | null) {
    this.cliModels.set('codex/default', model ?? 'default');
    if (model) {
      if (effort) this.cliEfforts.set(model, effort);
      else this.cliEfforts.delete(model);
    }
  }
  setCliModel(agent: string, model: string) {
    this.cliModels.set(agent, model);
    this.saveCliOptions();
  }
  setCliEffort(model: string, effort: string) {
    this.cliEfforts.set(model, effort);
    this.saveCliOptions();
  }
  setCliReadOnly(value: boolean) {
    this.cliReadOnly = value;
    this.saveCliOptions();
  }
  private saveCliOptions() {
    if (!this._syncKey?.startsWith('sess-')) return;
    safeSetStorage('cli.options.' + this._syncKey, {
      readOnly: this.cliReadOnly,
      autoReview: this.codexApproval === 'auto',
      models: Object.fromEntries(this.cliModels),
      efforts: Object.fromEntries(this.cliEfforts),
    });
  }
  get cliOptions() {
    return this.cliOptionsFor(this.agentModel);
  }
  private cliOptionsFor(agent: string) {
    const model = this.cliModels.get(agent);
    const effort = agent === 'codex/default' && model && model !== 'default'
      ? this.cliEfforts.get(model) : undefined;
    if (agent === 'codex/default') {
      return { model: model === 'default' ? undefined : model, readOnly: false, effort, approvalMode: this.codexApproval };
    }
    return { model: model === 'default' ? undefined : model, readOnly: this.cliReadOnly, effort };
  }

  prepareCliMessage(message: UserMessageBody, source: import('./logChatbox').InputSendSource): UserMessageBody {
    // Retry the prompt with the controls currently visible, not a stale permission snapshot.
    if (source === 'retry') {
      return { ...message, agentModel: this.agentModel, cliOptions: this.cliOptions };
    }
    const agentModel = message.agentModel || this.agentModel;
    const cliOptions = message.cliOptions ?? this.cliOptionsFor(agentModel);
    if (source === 'queue_auto' || source === 'steer') {
      if (agentModel === 'codex/default') {
        const approvalMode = cliOptions.approvalMode === this.codexApproval ? this.codexApproval : 'ask';
        return { ...message, agentModel, cliOptions: { ...cliOptions, approvalMode } };
      }
      // Queued prompts keep their model and cannot gain write access while waiting.
      return { ...message, agentModel, cliOptions: { ...cliOptions, readOnly: cliOptions.readOnly || this.cliReadOnly } };
    }
    if (message.cliOptions) {
      // The first message comes from a separate new-task composer.
      this.cliModels.set(agentModel, cliOptions.model ?? 'default');
      if (cliOptions.model && cliOptions.effort) this.cliEfforts.set(cliOptions.model, cliOptions.effort);
      if (agentModel === 'codex/default') this.codexApproval = cliOptions.approvalMode ?? 'ask';
      else this.cliReadOnly = cliOptions.readOnly;
      this.saveCliOptions();
    }
    return { ...message, agentModel, cliOptions };
  }

  mode: ChatMode = 'normal';
  planModeSource: PlanModeSource | undefined;
  private _selection: ModelSelectionData;
  private _lastManualSelection: ModelSelectionData | undefined;

  draftContent: UserMessageBlock[] = [];
  draftImages: AttachedImage[] = [];
  historyCursor = -1;
  modelTierSelection: ModelTierSelection | undefined;

  configedByUser = false;
  multiModel = false;
  selectedMultiModels: string[] = [];
  multiModelThinkLevels: Map<string, number> = new Map();

  selectedPlanRules: UsedPlanRule[] = [];
  designMode: boolean;

  private _designModeStorageKey: string;
  private _designModeSyncStorageKey: string;
  private _defaultPresetId?: string | (() => string);
  private _forceDefaultForUnconfiguredSelection = false;
  private _ignorePersistedManualSelection = false;
  private _deferSelectionLoad?: () => boolean;

  private _selectionLoaded = false;
  private _syncKey: string | null = null;
  private _chatboxController: ChatboxController | null = null;
  private _pendingControllerCallbacks: Array<(controller: ChatboxController) => void> = [];
  private _capabilitySelectionDisposer: (() => void) | undefined;
  private _capabilitySelectionVersion = 0;
  private _restoredModelCapabilitySelection:
    | {
        modelKey: string;
        selection: StoredModelCapabilitySelection;
      }
    | undefined;
  _receivingSync = false;

  get designModeStorageKey(): string {
    return this._designModeStorageKey;
  }

  get designModeSyncStorageKey(): string {
    return this._designModeSyncStorageKey;
  }

  get syncKey(): string | null {
    return this._syncKey;
  }

  constructor(options: ChatboxDataOptions = {}) {
    this._selection = getDefaultSelection();
    this._designModeStorageKey = options.designModeStorageKey ?? DESIGN_MODE_STORAGE_KEY;
    this._designModeSyncStorageKey = options.designModeSyncStorageKey ?? this._designModeStorageKey;
    this._defaultPresetId = options.defaultPresetId;
    this._forceDefaultForUnconfiguredSelection =
      options.forceDefaultForUnconfiguredSelection === true;
    this._ignorePersistedManualSelection = options.ignorePersistedManualSelection === true;
    this._deferSelectionLoad = options.deferSelectionLoad;
    this.designMode = safeGetStorage<boolean>(
      this._designModeSyncStorageKey,
      options.defaultDesignMode ?? true,
    );

    makeAutoObservable<
      ChatboxData,
      | '_selection'
      | '_lastManualSelection'
      | '_selectionLoaded'
      | '_syncKey'
      | '_chatboxController'
      | '_pendingControllerCallbacks'
      | '_designModeStorageKey'
      | '_designModeSyncStorageKey'
      | '_defaultPresetId'
      | '_forceDefaultForUnconfiguredSelection'
      | '_ignorePersistedManualSelection'
      | '_deferSelectionLoad'
      | '_capabilitySelectionDisposer'
      | '_capabilitySelectionVersion'
      | '_restoredModelCapabilitySelection'
    >(this, {
      _selection: observable,
      _lastManualSelection: false,
      _selectionLoaded: false,
      _syncKey: false,
      _chatboxController: false,
      _pendingControllerCallbacks: false,
      _designModeStorageKey: false,
      _designModeSyncStorageKey: false,
      _defaultPresetId: false,
      _forceDefaultForUnconfiguredSelection: false,
      _ignorePersistedManualSelection: false,
      _deferSelectionLoad: false,
      _capabilitySelectionDisposer: false,
      _capabilitySelectionVersion: observable,
      _restoredModelCapabilitySelection: observable.ref,
      _receivingSync: false,
      draftContent: observable.ref,
      draftImages: false,
      configedByUser: false,
    });
    this._capabilitySelectionDisposer = subscribeModelCapabilitySelection(() => {
      runInAction(() => {
        this._capabilitySelectionVersion += 1;
      });
    });
    chatboxSyncRegistry.add(this);
  }

  enableSync(key: string): void {
    this._syncKey = key;
    if (key.startsWith('sess-')) {
      const saved = safeGetStorage<{ readOnly: boolean; autoReview?: boolean; efforts?: Record<string, string>; models: Record<string, string> } | null>(
        'cli.options.' + key, null,
      );
      if (saved) {
        this.cliReadOnly = saved.readOnly === true;
        this.codexApproval = saved.autoReview ? 'auto' : 'ask';
        this.cliEfforts = new Map(Object.entries(saved.efforts ?? {}).filter(([, e]) => typeof e === 'string'));
        this.cliModels = new Map(Object.entries(saved.models ?? {}).filter(([, id]) => typeof id === 'string'));
      }
    }
  }

  disableSync(): void {
    if (this._syncKey) {
      this._syncKey = null;
    }
  }

  dispose(): void {
    this._capabilitySelectionDisposer?.();
    this._capabilitySelectionDisposer = undefined;
    chatboxSyncRegistry.delete(this);
    this._syncKey = null;
  }

  private broadcastSync(): void {
    if (!this._syncKey || this._receivingSync) return;
    // Spread to plain object to avoid DataCloneError with MobX observables
    const selection =
      this._selection.type === 'preset'
        ? {
            type: this._selection.type,
            id: this._selection.id,
            thinkLevel: this._selection.thinkLevel,
            planThinkLevel: this._selection.planThinkLevel,
          }
        : {
            type: this._selection.type,
            id: this._selection.id,
            thinkLevel: this._selection.thinkLevel,
          };
    chatboxSyncChannel.postMessage({
      syncKey: this._syncKey,
      mode: this.mode,
      selection,
      planModeSource: this.planModeSource,
      modelTierSelection: this.modelTierSelection,
    } satisfies ChatboxSyncPayload);
  }

  loadSelection(): void {
    if (this._selectionLoaded) return;
    if (this._deferSelectionLoad?.()) return;
    this._selectionLoaded = true;
    this._selection = this.getSelectionForCurrentCatalog();
    this.modelTierSelection = undefined;
    safeRemoveStorage(MODEL_TIER_SELECTION_STORAGE_KEY);
    if (this._selection.type !== 'single' || !isAutoModelKey(this._selection.id)) {
      this._lastManualSelection = this._selection;
    }
  }

  private getSelectionForCurrentCatalog(): ModelSelectionData {
    const defaultPresetId =
      typeof this._defaultPresetId === 'function' ? this._defaultPresetId() : this._defaultPresetId;
    return loadModelSelection({
      allModels: appController.agentModels ?? [],
      allPresets: appController.presetModel.allPresets,
      // Auto 虚拟 key（auto:<mode>）不存在于 catalog，与 Team API Key 一样
      // 走白名单豁免，避免持久化的 Auto 选择被归一化回默认 preset。
      additionalValidSingleModelKeys: [
        ...this.getAvailableTeamApiKeyModelKeys(),
        ...AUTO_ROUTING_MODES.map(buildAutoModelKey),
      ],
      defaultPresetId,
      forceDefaultForUnconfiguredSelection: this._forceDefaultForUnconfiguredSelection,
      ignorePersistedManualSelection: this._ignorePersistedManualSelection,

      isFallbackModelAvailable: model =>
        (!model.isCustom || appController.user.canUseByok) &&
        (!model.isEcoModel),
    });
  }

  private shouldDeferByokSelectionFallback(modelKey: string): boolean {
    return modelKey.startsWith('byok:') && appController.shouldDeferByokSelectionValidation;
  }

  private shouldDeferExternalAgentSelectionFallback(modelKey: string): boolean {
    if (!isExternalAgentModelKey(modelKey)) return false;
    const models = appController.agentModels ?? [];
    return !models.some(m => m.key === modelKey);
  }

  private getAvailableTeamApiKeyModelKeys(): string[] {
    return getAvailableTeamApiKeyModelKeys(
      getTeamApiKeyProvidersForContext(
        appController.teamApiKeyProviders ?? [],
        appController.user.currentContext,
      ),
    );
  }

  private shouldDeferTeamApiKeySelectionFallback(modelKey: string): boolean {
    if (!modelKey.startsWith('team:')) return false;
    return this.getAvailableTeamApiKeyModelKeys().includes(modelKey);
  }

  private shouldDeferSelectionFallback(modelKey: string): boolean {
    return (
      this.shouldDeferByokSelectionFallback(modelKey) ||
      this.shouldDeferTeamApiKeySelectionFallback(modelKey) ||
      this.shouldDeferExternalAgentSelectionFallback(modelKey)
    );
  }

  private getAvailableFallbackSelection(availableModels: AgentModel[]): ModelSelectionData {
    const fallback = availableModels[0];
    return { type: 'single', id: fallback?.key ?? '', thinkLevel: fallback ? getDefaultThinkLevel(fallback) : 0 };
  }

  /**
   * The raw persisted selection, bypassing reactive fallbacks (eco mode,
   * availability checks). Use this when you need to reason about what the
   * user actually configured (e.g. when deciding whether to mutate
   * `_selection` on Eco Mode toggle).
   */
  get rawSelection(): ModelSelectionData {
    this.loadSelection();
    return this._selection;
  }

  get presetReasoningSelection(): ModelSelectionData {
    return this.rawSelection;
  }

  private resolveSelection(_mapEcoPresetToFallback: boolean): ModelSelectionData {
    this.loadSelection();
    const selection = this._selection;
    const availableModels = [
      ...getContextScopedAgentModels(appController.agentModels ?? [], appController.user.currentContext),
      ...getTeamApiKeyAgentModels(appController.teamApiKeyProviders ?? [], appController.user.currentContext),
    ].filter(model => model.enabled !== false && model.isEcoModel !== true &&
      !window.praxisCliUnavailableReason?.(model.key) &&
      (model.isCustom === true || model.source === 'byok' || isExternalAgentModelKey(model.key)));
    if (selection.type === 'single') {
      if (!window.praxisCliUnavailableReason?.(selection.id) && this.shouldDeferSelectionFallback(selection.id)) return selection;
      const model = availableModels.find(model => model.key === selection.id);
      if (model) return { ...selection, thinkLevel: ensureCompatibleThinkLevel(model, selection.thinkLevel) };
    } else {
      const preset = appController.presetModel.allPresets.find(preset => preset.id === selection.id && preset.type !== 'system');
      if (preset && [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)].every(key => availableModels.some(model => model.key === key))) return selection;
    }
    return this.getAvailableFallbackSelection(availableModels);
  }

  get executionSelection(): ModelSelectionData {
    return this.resolveSelection(false);
  }

  get selection(): ModelSelectionData {
    return this.resolveSelection(true);
  }

  get planMode(): boolean {
    return this.mode === 'plan';
  }

  get modelRequestOptions() {
    this._capabilitySelectionVersion;
    const rawSelection = this.rawSelection;
    const resolvedSelection = this.selection;

    if (rawSelection.type !== 'single' || resolvedSelection.type !== 'single') {
      return undefined;
    }

    if (rawSelection.id !== resolvedSelection.id) {
      return undefined;
    }

    const model = findPreferredModelByKeyForChatbox(rawSelection.id);
    if (!model) {
      return undefined;
    }

    return resolveModelRequestOptions(
      model,
      this.getEffectiveModelCapabilitySelection(rawSelection.id),
    );
  }

  getEffectiveModelCapabilitySelection(modelKey: string): StoredModelCapabilitySelection {
    this._capabilitySelectionVersion;
    const storedSelection = loadModelCapabilitySelection(modelKey);
    if (this._restoredModelCapabilitySelection?.modelKey !== modelKey) {
      return storedSelection;
    }

    return {
      ...storedSelection,
      ...this._restoredModelCapabilitySelection.selection,
    };
  }

  restoreManagerWorkerCapabilitySelection(modelKey: string, thinkLevel: number): void {
    this._restoredModelCapabilitySelection = {
      modelKey,
      selection: {
        thinkingEnabled: thinkLevel > 0,
      },
    };
  }

  clearRestoredModelCapabilitySelection(): boolean {
    if (!this._restoredModelCapabilitySelection) {
      return false;
    }
    this._restoredModelCapabilitySelection = undefined;
    return true;
  }

  get modelRequestFields(): {
    effort?: string;
    speed?: 'fast';
    context_window_tokens?: number;
  } {
    const options = this.modelRequestOptions;
    if (!options) {
      return {};
    }

    const fields = {
      ...(options.selectedEffortLabel ? { effort: options.selectedEffortLabel } : {}),
      ...(options.fastModeEnabled ? { speed: 'fast' as const } : {}),
      ...(typeof options.selectedContextWindowTokens === 'number'
        ? { context_window_tokens: options.selectedContextWindowTokens }
        : {}),
    };

    return fields;
  }

  get deepMode(): boolean {
    return this.mode === 'longrun';
  }

  get thinkLevel(): number {
    return this.getThinkLevelForMode(this.mode === 'plan' ? 'plan' : 'normal');
  }

  getThinkLevelForMode(mode: 'normal' | 'plan'): number {
    this._capabilitySelectionVersion;
    // Preserve the explicit reasoning level from restored selections.
    const rawSel = this.presetReasoningSelection;
    const rawLevel =
      rawSel.type === 'single'
        ? rawSel.thinkLevel
        : mode === 'plan'
          ? rawSel.planThinkLevel
          : rawSel.thinkLevel;

    const primaryModelKey = (mode === 'plan' ? this.planModel : this.agentModel).split(',')[0];
    const currentModel = findPreferredModelByKeyForChatbox(primaryModelKey);

    // When the new capability panel's Thinking toggle is explicitly off,
    // override thinkLevel to 0 so the backend receives thinkBudget=0.
    // Only apply this for genuine single-model selections; presets manage
    // their own thinking level through reasoningLevels and must not be
    // affected by per-model capability state.
    if (
      rawSel.type === 'single' &&
      currentModel &&
      shouldShowThinkingToggle(currentModel) &&
      hasEffortCapability(currentModel)
    ) {
      const stored = resolveModelCapabilitySelection(currentModel, this.getEffectiveModelCapabilitySelection(primaryModelKey));
      if (stored.thinkingEnabled === false) {
        return 0;
      }
      if (stored.effortLevel !== undefined) {
        return ensureCompatibleThinkLevel(currentModel, stored.effortLevel);
      }
    }

    // If the selected preset carries its own reasoning levels, they take
    // precedence over the model-level levels so agent + plan stay consistent
    // under the preset (see modelPreset.ts / buildPresetFromSolution).
    // Custom presets retain their own reasoning levels.
    const presetLevels = getEffectiveReasoningLevels(
      rawSel,
      appController.presetModel.allPresets,
      currentModel,
    );
    if (
      rawSel.type === 'preset' &&
      presetLevels.length > 0 &&
      presetLevels !== (currentModel?.reasoningLevels ?? [])
    ) {
      return clampThinkLevelToLevels(presetLevels, rawLevel);
    }
    return ensureCompatibleThinkLevel(currentModel, rawLevel);
  }

  get agentModel(): string {
    return appController.presetModel.getEffectiveModels(this.selection).agentModel;
  }

  get planModel(): string {
    return appController.presetModel.getEffectiveModels(this.executionSelection).planModel;
  }

  // 备注：默认选择default模型；运行态先过滤空字符串，再在 userModels 为空时
  // fallback 到 defaultModels，避免空 reviewModel 透传到 ts-agent 触发
  // `code-reviewer-` 这种无效动态子代理 / provider 路由失败。
  get reviewModel(): string {
    const { userModels, defaultModels, multiModel, useDefault } = appController.reviewerConfig;
    const sanitize = (list: string[]): string[] =>
      list.map((m) => m?.trim()).filter((m): m is string => !!m && m.length > 0);
    const primary = sanitize(useDefault ? defaultModels : userModels);
    const fallback = sanitize(defaultModels);
    const models = primary.length > 0 ? primary : fallback;
    if (models.length === 0) return '';
    if (!multiModel) return models[0];
    return models.join(',');
  }

  get multiModelEnabled(): boolean {
    return this.planModel.split(',').filter(Boolean).length > 1;
  }

  setUserConfiged() {
    this.configedByUser = true;
  }

  /** Historical drafts may carry a hosted tier; restoring it cannot select that mode. */
  selectModelTier(_tier: ModelTierSelection) {
    this.clearModelTierSelection();
  }

  clearModelTierSelection(removePersistedModelTier = true) {
    this.modelTierSelection = undefined;
    if (removePersistedModelTier) {
      safeRemoveStorage(MODEL_TIER_SELECTION_STORAGE_KEY);
    }
  }

  setMultiModel(value: boolean) {
    this.multiModel = value;
  }

  toggleMultiModelSelection(modelKey: string) {
    const index = this.selectedMultiModels.indexOf(modelKey);
    if (index >= 0) {
      this.selectedMultiModels.splice(index, 1);
      this.multiModelThinkLevels.delete(modelKey);
    } else {
      this.selectedMultiModels.push(modelKey);
    }
  }

  getMultiModelThinkLevel(modelKey: string): number {
    if (this.multiModelThinkLevels.has(modelKey)) {
      return this.multiModelThinkLevels.get(modelKey)!;
    }
    const model = findPreferredModelByKeyForChatbox(modelKey);
    return getDefaultThinkLevel(model);
  }

  setMultiModelThinkLevel(modelKey: string, level: number) {
    this.multiModelThinkLevels.set(modelKey, level);
  }

  setMode(value: ChatMode, planModeSource?: PlanModeSource) {
    const previousMode = this.mode;
    this.mode = value;
    this.planModeSource =
      value === 'plan'
        ? (planModeSource ?? (previousMode === 'plan' ? this.planModeSource : 'manual'))
        : undefined;
    this.applySelectionRestrictions();
    this.broadcastSync();
  }

  setPlanMode(value: boolean, source: PlanModeSource = 'manual') {
    if (value && this.designMode) {
      this.setDesignMode(false);
    }
    this.setMode(value ? 'plan' : 'normal', value ? source : undefined);
  }

  setDeepMode(value: boolean) {
    this.setMode(value ? 'longrun' : 'normal');
  }

  setSelection(selection: ModelSelectionData, persist = false) {
    this.clearModelTierSelection(persist);
    this.clearRestoredModelCapabilitySelection();
    this._selectionLoaded = true;
    this._selection = selection;
    if (selection.type !== 'single' || !isAutoModelKey(selection.id)) {
      this._lastManualSelection = selection;
    }
    this.applySelectionRestrictions();
    if (persist) {
      saveModelSelection(selection);
    }
    this.broadcastSync();
  }

  setAgentModel(modelKey: string, persist = false) {
    this.clearModelTierSelection(persist);
    this.clearRestoredModelCapabilitySelection();
    this._selectionLoaded = true;
    const model = findPreferredModelByKeyForChatbox(modelKey);
    const defaultThinkLevel = getDefaultThinkLevel(model);

    const newSelection: SingleSelectionData = {
      type: 'single',
      id: modelKey,
      thinkLevel: defaultThinkLevel,
    };
    this._selection = newSelection;
    this._lastManualSelection = newSelection;
    this.applySelectionRestrictions();
    if (persist) {
      saveModelSelection(this._selection);
    }
    this.broadcastSync();
  }

  selectAutoModel(mode: (typeof AUTO_ROUTING_MODES)[number]) {
    if (this._selection.type !== 'single' || !isAutoModelKey(this._selection.id)) {
      this._lastManualSelection = this._selection;
    }
    this.setSelection(
      {
        type: 'single',
        id: buildAutoModelKey(mode),
        thinkLevel: getDefaultThinkLevel(undefined),
      },
      true,
    );
  }

  restoreManualModelSelection() {
    const previous = this._lastManualSelection;
    if (previous?.type === 'single' && !isAutoModelKey(previous.id)) {
      this.setSelection(previous, true);
      return;
    }

    const preferredModelKey =
      previous?.type === 'preset'
        ? appController.presetModel.findPreset(previous.id)?.agentModel
        : undefined;
    const isUsable = (candidate: AgentModel | undefined) =>
      candidate !== undefined &&
      candidate.enabled !== false &&
      (!candidate.isCustom || appController.user.canUseByok) &&
      (!candidate.isEcoModel);
    const preferredModel = preferredModelKey
      ? findPreferredModelByKeyForChatbox(preferredModelKey)
      : undefined;
    const model = [preferredModel, ...(appController.agentModels ?? [])].find(isUsable);
    if (!model) return;

    this.setSelection(
      { type: 'single', id: model.key, thinkLevel: getDefaultThinkLevel(model) },
      true,
    );
  }

  setThinkLevel(level: number, persist = false) {
    this.clearRestoredModelCapabilitySelection();
    this._selectionLoaded = true;
    if (this.mode === 'plan' && this._selection.type === 'preset') {
      this._selection = { ...this._selection, planThinkLevel: level } as PresetSelectionData;
    } else {
      this._selection = { ...this._selection, thinkLevel: level };
    }
    if (this._selection.type !== 'single' || !isAutoModelKey(this._selection.id)) {
      this._lastManualSelection = this._selection;
    }
    if (persist) {
      saveModelSelection(this._selection);
    }
    this.broadcastSync();
  }

  setSelectedPlanRules(rules: UsedPlanRule[]) {
    this.selectedPlanRules = rules;
  }

  addPlanRule(rule: UsedPlanRule) {
    if (!this.selectedPlanRules.find(r => r.id === rule.id)) {
      this.selectedPlanRules.push(rule);
    }
  }

  removePlanRule(ruleId: string) {
    this.selectedPlanRules = this.selectedPlanRules.filter(r => r.id !== ruleId);
  }

  clearPlanRules() {
    this.selectedPlanRules = [];
  }

  setDesignMode(value: boolean) {
    this.designMode = value;
    if (value && this.planMode) {
      this.mode = 'normal';
      this.planModeSource = undefined;
      this.applySelectionRestrictions();
      this.broadcastSync();
    }
    safeSetStorage<boolean>(this._designModeSyncStorageKey, value);
    applyDesignModeSync(this._designModeSyncStorageKey, value);
    chatboxSyncChannel.postMessage({
      designMode: value,
      designModeStorageKey: this._designModeSyncStorageKey,
    } satisfies ChatboxSyncPayload);
  }

  refreshDesignModeFromStorage() {
    const stored = safeGetStorage<boolean | null>(this._designModeSyncStorageKey, null);
    if (stored !== null && stored !== this.designMode) {
      this.designMode = stored;
    }
  }

  /** Persist the current designMode value to storage if it hasn't been written yet. */
  ensureDesignModePersisted() {
    const stored = safeGetStorage<boolean | null>(this._designModeSyncStorageKey, null);
    if (stored === null) {
      safeSetStorage<boolean>(this._designModeSyncStorageKey, this.designMode);
    }
  }

  cacheDraft(content: UserMessageBlock[], images: AttachedImage[]) {
    this.draftContent = content;
    this.draftImages = images;
  }

  bindChatboxController(controller: ChatboxController) {
    this._chatboxController = controller;
    if (this._pendingControllerCallbacks.length > 0) {
      const callbacks = this._pendingControllerCallbacks;
      this._pendingControllerCallbacks = [];
      for (const cb of callbacks) {
        try {
          cb(controller);
        } catch (err) {
          console.error('[ChatboxData] pending controller callback failed', err);
        }
      }
    }
  }

  unbindChatboxController(controller: ChatboxController) {
    if (this._chatboxController === controller) {
      this._chatboxController = null;
    }
  }

  /**
   * Run `cb` with the ChatboxController. If the controller is already bound,
   * invokes synchronously; otherwise queues until `bindChatboxController` fires.
   * Useful when opening a session from outside and needing to drive the editor
   * (e.g. insert skill mention) once the chatbox has mounted.
   */
  whenChatboxReady(cb: (controller: ChatboxController) => void) {
    if (this._chatboxController) {
      cb(this._chatboxController);
      return;
    }
    this._pendingControllerCallbacks.push(cb);
  }

  focus() {
    this._chatboxController?.focus();
  }

  clearCache() {
    this.draftContent = [];
    this.draftImages = [];
    this.historyCursor = -1;
  }

  clear() {
    this.clearRestoredModelCapabilitySelection();
    this.mode = 'normal';
    this._selectionLoaded = false;
    this.loadSelection();
    this.configedByUser = false;
    this.multiModel = false;
    this.selectedMultiModels = [];
    this.multiModelThinkLevels = new Map();
    this.selectedPlanRules = [];
    this.clearCache();
  }

  private applySelectionRestrictions() {
    const selectedModelKey = this._selection.type === 'single' ? this._selection.id : undefined;
    const normalized = normalizeChatboxStateForExternalAgentModel(selectedModelKey, {
      mode: this.mode,
      multiModel: this.multiModel,
      selectedMultiModels: this.selectedMultiModels,
      selectedPlanRulesCount: this.selectedPlanRules.length,
    });

    this.mode = normalized.mode;
    this.multiModel = normalized.multiModel;
    this.selectedMultiModels = normalized.selectedMultiModels;

    if (normalized.clearMultiModelThinkLevels) {
      this.multiModelThinkLevels = new Map();
    }
    if (normalized.clearPlanRules) {
      this.selectedPlanRules = [];
    }
  }
}
