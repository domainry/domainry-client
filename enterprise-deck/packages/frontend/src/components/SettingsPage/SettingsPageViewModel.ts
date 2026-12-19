import { toastController } from '@/components/Toast';
import type {
  AppConfig,
  MCPAuthState,
  MCPCheckItem,
  MCPConfig,
  MCPServer,
  SubagentColor,
  SubagentData,
} from '@/types/localSettings';
import { t } from '@lingui/core/macro';
import { debounce } from 'lodash-es';
import { makeAutoObservable, runInAction, toJS } from 'mobx';
import { appController } from '../../models/AppController';
import { ipcEvent, ipcService } from '../../services/IPCService';
import { mcpCacheService } from '../../services/MCPCacheService';
import { themeRegistry } from '../../themes';
import { getEnabledServersSet, loadMCPConfig } from '../../utils/mcpConfigLoader';
import {
  normalizeDiffSettings,
  normalizeEditorSettings,
  normalizeTerminalSettings,
} from './SettingsDefaults';

export type SettingsSection =
  | 'general'
  | 'orchestration'
  | 'sub-agent'
  | 'mcp'
  | 'permissions'
  | 'user-rules'
  | 'proxy'
  | 'subagent'
  | 'skill'
  | 'models'
  | 'archive'
  | 'terminal'
  | 'editor'
  | 'diff'
  | 'lsp'
  | 'reviewer'
  | 'agent-personalization'
  | 'internal';

/**
 * ViewModel for SettingsPage
 * Handles all settings state and business logic
 */

const allSettingSections: SettingsSection[] = [
  'general',
  'orchestration',
  'user-rules',
  'permissions',
  'mcp',
  'models',
  'archive',
  'terminal',
  'editor',
  'diff',
  'lsp',
  'subagent',
  'skill',
  'reviewer',
  'agent-personalization',
  'internal',
];

const normalizeSettingsSectionTarget = (target: string): SettingsSection => {
  if (target === 'integration' || target === 'channels') return 'general';
  if (allSettingSections.includes(target as SettingsSection)) return target as SettingsSection;
  return 'general';
};

const normalizeBuiltinSubagentType = (
  agentType: string | undefined,
  name: string | undefined,
  isBuiltin: boolean | undefined,
) => {
  if (!isBuiltin) {
    return agentType;
  }

  if (agentType === 'multi-plan-coordinator' || agentType === 'Multi-Model Planner') {
    return 'Multi-model-planner';
  }

  if (name === 'multi-plan-coordinator' || name === 'Multi-Model Planner') {
    return 'Multi-model-planner';
  }

  return agentType;
};

export class SettingsPageViewModel {
  // General config
  config: AppConfig | null = null;

  // User Rules (AGENTS.md) settings
  verdentMdContent = '';
  originalVerdentMdContent = '';
  isLoadingVerdentMd = true;
  userRulesUnavailable = false;

  // MCP settings
  mcpConfig: MCPConfig = {};
  enabledMCPServers = new Set<string>();
  isSavingMCP = false;

  // UI 状态 - 只保留展开状态，其他状态由全局服务管理
  expanded = new Set<string>();

  // Terminal settings
  terminal = normalizeTerminalSettings(appController.settings?.terminal);

  // Editor settings
  editor = normalizeEditorSettings(appController.settings?.editor);
  diff = normalizeDiffSettings(appController.settings?.diff);

  // UI state
  activeSection: SettingsSection = 'general';
  addMCPServerRequest = false;

  // MCP editing state (owned by parent)
  mcpEditing = {
    mode: 'list' as 'list' | 'edit',
    editingServer: null as string | null,
    editingConfig: '',
    initialConfig: '',
    showDiscardConfirm: false,
  };

  // Subagent editing state (owned by parent)
  // `rawModel` preserves the original persisted model when the form shows an
  // Eco-aligned value, so that saving without touching the model selector does
  // not silently overwrite the user's non-Eco configuration.
  subagentEditing = {
    mode: 'list' as 'list' | 'edit',
    editingId: null as string | null,
    agentType: undefined as string | undefined,
    isBuiltin: false,
    rawModel: undefined as string | undefined,
    form: {
      name: '',
      description: '',
      prompt: '',
      model: undefined as string | undefined,
    },
    initialForm: {
      name: '',
      description: '',
      prompt: '',
      model: undefined as string | undefined,
    },
    currentColor: 'dark-green' as SubagentColor,
    saving: false,
    showDiscardConfirm: false,
  };

  // LSP settings state
  lspSearchQuery = '';
  highlightTarget: string | null = null;

  constructor() {
    // MobX action wrapping drops lodash's flush method on native class fields.
    makeAutoObservable<this, 'debouncedSaveVerdentMd'>(this, { debouncedSaveVerdentMd: false });
    // Create debounced save functions
    this.debouncedSaveVerdentMd = debounce(this.saveVerdentMd.bind(this), 500);
    this.debouncedSaveTerminalSettings = debounce(this.doSaveTerminalSettings.bind(this), 500);
    this.debouncedSaveEditorSettings = debounce(this.doSaveEditorSettings.bind(this), 500);
    this.debouncedSaveDiffSettings = debounce(this.doSaveDiffSettings.bind(this), 500);
  }

  // Debounced functions (not observable)
  private debouncedSaveVerdentMd: ReturnType<typeof debounce>;
  private debouncedSaveTerminalSettings: () => void;
  private debouncedSaveEditorSettings: () => void;
  private debouncedSaveDiffSettings: () => void;

  // Event listener cleanup
  private mcpChangeDisposer: (() => void) | null = null;

  async init() {
    await this.fetchConfig();
    await this.fetchVerdentMd();
    await this.loadMCPConfig();
    this.setupMCPChangeListener();
  }

  destroy() {
    this.debouncedSaveVerdentMd.flush();
    if (this.mcpChangeDisposer) {
      this.mcpChangeDisposer();
      this.mcpChangeDisposer = null;
    }
  }

  private setupMCPChangeListener() {
    this.mcpChangeDisposer = ipcEvent.on('mcp:changed', async () => {
      await this.loadMCPConfig();
    });
  }

  setActiveSection(section: SettingsSection) {
    if (!allSettingSections.includes(section)) return;

    // Guard: if currently editing MCP, don't allow section switch
    if (this.mcpEditing.mode === 'edit' && section !== 'mcp') {
      if (this.isMCPDirty) {
        this.mcpEditing.showDiscardConfirm = true;
        return;
      }
      this.exitMCPEdit();
    }

    // Guard: if currently editing subagent, don't allow section switch
    if (this.subagentEditing.mode === 'edit' && section !== 'subagent') {
      // Show discard confirmation if there are unsaved changes
      if (this.isSubagentDirty) {
        this.subagentEditing.showDiscardConfirm = true;
        return;
      }
      this.exitSubagentEdit();
    }

    if (this.activeSection === 'user-rules') this.debouncedSaveVerdentMd.flush();
    this.activeSection = section;
  }

  setLspSearchQuery(search: string) {
    this.lspSearchQuery = search;
  }

  navigateToTargetIfNeeded(target?: string) {
    if (!target) return;

    // Handle special targets with actions (e.g., 'user-rules:edit:ruleId')
    if (target.includes(':')) {
      const parts = target.split(':');
      const section = normalizeSettingsSectionTarget(parts[0]);
      const action = parts[1];
      const param = parts[2];

      runInAction(() => {
        this.setActiveSection(section);
      });

      // Handle user-rules:edit:ruleId or user-rules:view:ruleId — plan rules removed
      return;
    }

    runInAction(() => {
      this.setActiveSection(normalizeSettingsSectionTarget(target));
    });
  }

  setVerdentMdContent(value: string) {
    this.verdentMdContent = value;
  }

  setVerdentMdContentWithAutoSave(value: string) {
    this.verdentMdContent = value;
    // Auto-save with debounce
    this.debouncedSaveVerdentMd();
  }

  async updateUpdateMode(mode: 'auto' | 'startup' | 'manual') {
    try {
      // Save immediately
      await appController.updateSettings({ updateMode: mode });

      // Update local config to keep UI in sync
      if (this.config) {
        this.config.updateMode = mode;
      }
    } catch (error) {
      console.error('[SettingsPageVM] Error updating update mode:', error);
      // Show error toast to user
      this.showErrorToast(
        `Failed to update settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateDebugSubagentEnable(enabled: boolean) {
    try {
      await appController.updateSettings({ debugSubagentEnable: enabled });

      if (this.config) {
        this.config.debugSubagentEnable = enabled;
      }
    } catch (error) {
      console.error('[SettingsPageVM] Error updating debug subagent enable:', error);
      this.showErrorToast(
        `Failed to update settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateSmartSuggestionsEnabled(enabled: boolean) {
    try {
      await appController.updateSettings({ smartSuggestionsEnabled: enabled });

      if (this.config) {
        this.config.smartSuggestionsEnabled = enabled;
      }
    } catch (error) {
      console.error('[SettingsPageVM] Error updating smart suggestions enable:', error);
      this.showErrorToast(
        `Failed to update settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateKeepAppActiveEnabled(enabled: boolean) {
    try {
      await appController.updateSettings({ keepAppActiveEnabled: enabled });

      if (this.config) {
        this.config.keepAppActiveEnabled = enabled;
      }
    } catch (error) {
      console.error('[SettingsPageVM] Error updating keep app active setting:', error);
      this.showErrorToast(
        `Failed to update settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async updateMemoryOptimizationEnabled(enabled: boolean) {
    try {
      await appController.updateSettings({ memoryOptimizationEnabled: enabled });

      if (this.config) {
        this.config.memoryOptimizationEnabled = enabled;
      }
    } catch (error) {
      console.error('[SettingsPageVM] Error updating memory optimization setting:', error);
      this.showErrorToast(
        `Failed to update settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  setTerminalFontSize(value: number) {
    this.terminal.fontSize = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalFontFamily(value: string) {
    this.terminal.fontFamily = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalCursorStyle(value: 'block' | 'underline' | 'bar') {
    this.terminal.cursorStyle = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalCursorBlink(value: boolean) {
    this.terminal.cursorBlink = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalLineHeight(value: number) {
    this.terminal.lineHeight = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalCursorWidth(value: number) {
    this.terminal.cursorWidth = value;
    this.debouncedSaveTerminalSettings();
  }

  setTerminalLetterSpacing(value: number) {
    this.terminal.letterSpacing = value;
    this.debouncedSaveTerminalSettings();
  }

  // Editor settings methods
  setEditorFontSize(value: number) {
    this.editor.fontSize = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorTabSize(value: number) {
    this.editor.tabSize = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorAutoSave(value: boolean) {
    this.editor.autoSave = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorAutoSaveDelay(value: number) {
    this.editor.autoSaveDelay = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorShowMinimap(value: boolean) {
    this.editor.showMinimap = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorShowLineNumbers(value: boolean) {
    this.editor.showLineNumbers = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorWordWrap(value: boolean) {
    this.editor.wordWrap = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorFormatOnPaste(value: boolean) {
    this.editor.formatOnPaste = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorFormatOnType(value: boolean) {
    this.editor.formatOnType = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorRenderWhitespace(value: 'none' | 'boundary' | 'selection' | 'trailing' | 'all') {
    this.editor.renderWhitespace = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorSmoothScrolling(value: boolean) {
    this.editor.smoothScrolling = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorMouseWheelZoom(value: boolean) {
    this.editor.mouseWheelZoom = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorStickyScroll(value: boolean) {
    this.editor.stickyScroll = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorBracketPairColorization(value: boolean) {
    this.editor.bracketPairColorization = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorFolding(value: boolean) {
    this.editor.folding = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorRenderLineHighlight(value: 'none' | 'gutter' | 'line' | 'all') {
    this.editor.renderLineHighlight = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorCursorBlinking(value: 'blink' | 'smooth' | 'phase' | 'expand' | 'solid') {
    this.editor.cursorBlinking = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorCursorStyle(value: 'line' | 'block' | 'underline') {
    this.editor.cursorStyle = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorHighlightActiveIndentGuide(value: boolean) {
    this.editor.highlightActiveIndentGuide = value;
    this.debouncedSaveEditorSettings();
  }

  setEditorTheme(value: string) {
    this.editor.theme = value as typeof this.editor.theme;
    this.debouncedSaveEditorSettings();
  }

  // Diff settings methods
  setDiffViewMode(value: 'side-by-side' | 'inline') {
    this.diff.viewMode = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffFontSize(value: number) {
    this.diff.fontSize = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffShowLineNumbers(value: boolean) {
    this.diff.showLineNumbers = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffShowMinimap(value: boolean) {
    this.diff.showMinimap = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffWordWrap(value: boolean) {
    this.diff.wordWrap = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffRenderWhitespace(value: 'none' | 'boundary' | 'selection' | 'trailing' | 'all') {
    this.diff.renderWhitespace = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffIgnoreTrimWhitespace(value: boolean) {
    this.diff.ignoreTrimWhitespace = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffHideUnchangedRegions(value: boolean) {
    this.diff.hideUnchangedRegions = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffSmoothScrolling(value: boolean) {
    this.diff.smoothScrolling = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffMouseWheelZoom(value: boolean) {
    this.diff.mouseWheelZoom = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffStickyScroll(value: boolean) {
    this.diff.stickyScroll = value;
    this.debouncedSaveDiffSettings();
  }

  setDiffBracketPairColorization(value: boolean) {
    this.diff.bracketPairColorization = value;
    this.debouncedSaveDiffSettings();
  }

  // Fetch methods
  async fetchConfig() {
    const data = await ipcService.appConfig.get();
    runInAction(() => {
      appController.settings = data;
    });
    this.config = data;
    this.terminal = normalizeTerminalSettings(data.terminal);
    this.editor = normalizeEditorSettings(data.editor);
    if (this.editor.theme) {
      themeRegistry.setPreference({ selectedFamily: this.editor.theme });
    }
    this.diff = normalizeDiffSettings((data as AppConfig).diff);
  }

  private async fetchVerdentMd() {
    this.isLoadingVerdentMd = true;
    try {
      const result = await ipcService.file.readVerdentFile('AGENTS.md');
      runInAction(() => {
        this.userRulesUnavailable = !result.success;
        this.verdentMdContent = result.success ? result.data ?? '' : '';
        this.originalVerdentMdContent = this.verdentMdContent;
      });
    } catch {
      runInAction(() => { this.userRulesUnavailable = true; });
    } finally {
      runInAction(() => { this.isLoadingVerdentMd = false; });
    }
  }

  // Save methods
  private async doSaveTerminalSettings() {
    try {
      await appController.updateSettings({
        terminal: toJS(this.terminal),
      });
    } catch (error) {
      console.error('Failed to save terminal settings:', error);
      // For debounced operations, just log the error - the user will see inconsistent state
      // Consider adding a toast notification if this becomes a frequent issue
    }
  }

  private async doSaveEditorSettings() {
    try {
      await appController.updateSettings({
        editor: toJS(this.editor),
      });
      if (this.editor.theme) {
        themeRegistry.setPreference({ selectedFamily: this.editor.theme });
      }
    } catch (error) {
      console.error('Failed to save editor settings:', error);
    }
  }

  private async doSaveDiffSettings() {
    try {
      await appController.updateSettings({
        diff: toJS(this.diff),
      });
    } catch (error) {
      console.error('Failed to save diff settings:', error);
    }
  }

  async saveVerdentMd() {
    const text = this.verdentMdContent;
    if (this.isLoadingVerdentMd || this.userRulesUnavailable) return;
    try {
      await ipcService.file.writeVerdentFile('AGENTS.md', text);
      runInAction(() => { this.originalVerdentMdContent = text; });
    } catch (error) {
      toastController.error({ title: t`Failed to save user rules`, error });
    }
  }

  // MCP methods
  private async loadMCPConfig() {
    const config = await loadMCPConfig();
    runInAction(() => {
      this.mcpConfig = config;
      this.enabledMCPServers = getEnabledServersSet(config);
    });
  }

  private async saveMCPConfig(newConfig: MCPConfig) {
    this.isSavingMCP = true;
    try {
      await ipcService.file.writeVerdentFile('mcp.json', JSON.stringify(newConfig, null, 2));
    } catch (error) {
      await this.loadMCPConfig();
      throw error;
    } finally {
      this.isSavingMCP = false;
    }
  }

  async mergeServers(serversToMerge: Record<string, MCPServer>) {
    const newConfig = { ...this.mcpConfig };

    if (!newConfig.mcpServers) {
      newConfig.mcpServers = {};
    }

    // Merge the new servers into existing configuration
    Object.entries(serversToMerge).forEach(([name, config]) => {
      newConfig.mcpServers![name] = config;
    });

    this.mcpConfig = newConfig;

    // Update enabledMCPServers set based on enabled property
    this.enabledMCPServers = new Set(
      Object.entries(newConfig.mcpServers)
        .filter(([_, config]) => config.enabled !== false)
        .map(([name, _]) => name),
    );

    // Auto-save after merge
    await this.saveMCPConfig(newConfig);

    // After adding/updating servers, immediately refresh status for the affected ones if enabled
    // This avoids showing "0 tools enabled" until the next manual refresh
    for (const [name] of Object.entries(serversToMerge)) {
      const isEnabled = newConfig.mcpServers?.[name]?.enabled !== false;
      if (isEnabled) {
        mcpCacheService.refreshServer(name);
      }
    }
  }

  async deleteMCPServer(serverName: string) {
    const newConfig = { ...this.mcpConfig };

    if (!newConfig.mcpServers) {
      return;
    }

    const serverConfig = newConfig.mcpServers[serverName];
    if (serverConfig?.url) {
      await mcpCacheService.logout(serverName);
    }

    delete newConfig.mcpServers[serverName];

    // Remove from enabled servers set
    const newEnabledServers = new Set(this.enabledMCPServers);
    newEnabledServers.delete(serverName);
    this.enabledMCPServers = newEnabledServers;

    this.mcpConfig = newConfig;

    // 清除相关状态和缓存
    mcpCacheService.clearServerCache(serverName);
    this.expanded.delete(serverName);

    // Auto-save after delete
    await this.saveMCPConfig(newConfig);
  }

  // Method to handle Add MCP Server from header
  handleAddMCPServer() {
    // Trigger the MCPSection's handleAddServer method
    // We'll need to pass this through props or use an event
    this.addMCPServerRequest = true;
  }

  // ============ MCP Editing Methods ============

  startMCPEdit(serverName: string | null, config: string) {
    this.mcpEditing = {
      mode: 'edit',
      editingServer: serverName,
      editingConfig: config,
      initialConfig: config,
      showDiscardConfirm: false,
    };
  }

  setMCPEditingConfig(config: string) {
    this.mcpEditing.editingConfig = config;
  }

  exitMCPEdit() {
    this.mcpEditing = {
      mode: 'list',
      editingServer: null,
      editingConfig: '',
      initialConfig: '',
      showDiscardConfirm: false,
    };
  }

  requestExitMCPEdit() {
    if (!this.isMCPDirty) {
      this.exitMCPEdit();
      return;
    }
    this.mcpEditing.showDiscardConfirm = true;
  }

  confirmDiscardMCPEditing() {
    this.mcpEditing.showDiscardConfirm = false;
    this.exitMCPEdit();
  }

  closeMCPDiscardDialog() {
    this.mcpEditing.showDiscardConfirm = false;
  }

  get isMCPDirty(): boolean {
    return this.mcpEditing.editingConfig !== this.mcpEditing.initialConfig;
  }

  get isMCPEditing(): boolean {
    return this.mcpEditing.mode === 'edit';
  }

  // ============ Subagent Editing Methods ============

  private static readonly NAME_MAX = 20;
  private static readonly NAME_PATTERN = /^[a-zA-Z0-9-]+$/;
  private static readonly colorPalette: SubagentColor[] = [
    'dark-green',
    'light-green',
    'red-orange',
    'amber',
    'cyan',
    'blue',
    'pink',
    'purple',
  ];

  private pickRandomColor(): SubagentColor {
    const palette = SettingsPageViewModel.colorPalette;
    const index = Math.floor(Math.random() * palette.length);
    return palette[index];
  }

  private createEmptyForm() {
    return {
      name: '',
      description: '',
      prompt: '',
      model: '' as string,
    };
  }

  startCreateSubagent() {
    const baseForm = this.createEmptyForm();
    this.subagentEditing = {
      mode: 'edit',
      editingId: null,
      agentType: undefined,
      isBuiltin: false,
      rawModel: baseForm.model,
      form: { ...baseForm },
      initialForm: { ...baseForm },
      currentColor: this.pickRandomColor(),
      saving: false,
      showDiscardConfirm: false,
    };
  }

  startEditSubagent(agent: SubagentData) {
    const normalizedAgentType = normalizeBuiltinSubagentType(
      agent.agentType,
      agent.name,
      agent.isInner,
    );
    const rawModel = agent.model ?? '';
    const alignedModel = rawModel;
    const form = {
      name: (agent.name ?? '').slice(0, SettingsPageViewModel.NAME_MAX),
      description: agent.description ?? '',
      prompt: agent.prompt ?? '',
      model: alignedModel,
    };
    this.subagentEditing = {
      mode: 'edit',
      editingId: agent.id,
      agentType: normalizedAgentType,
      isBuiltin: agent.isInner === true,
      rawModel,
      form,
      initialForm: { ...form },
      currentColor: agent.color ?? 'dark-green',
      saving: false,
      showDiscardConfirm: false,
    };
  }

  setSubagentField(field: 'name' | 'description' | 'prompt' | 'model', value: string | undefined) {
    if (field === 'name' && typeof value === 'string') {
      this.subagentEditing.form.name = value.slice(0, SettingsPageViewModel.NAME_MAX);
      return;
    }
    if (field === 'model' && typeof value === 'string') {
      this.subagentEditing.form.model = value;
      return;
    }
    if (typeof value === 'string') {
      this.subagentEditing.form[field] = value;
    }
  }

  requestExitSubagentEdit() {
    if (!this.isSubagentDirty) {
      this.exitSubagentEdit();
      return;
    }
    this.subagentEditing.showDiscardConfirm = true;
  }

  exitSubagentEdit() {
    this.subagentEditing = {
      mode: 'list',
      editingId: null,
      agentType: undefined,
      isBuiltin: false,
      rawModel: undefined,
      form: this.createEmptyForm(),
      initialForm: this.createEmptyForm(),
      currentColor: 'dark-green',
      saving: false,
      showDiscardConfirm: false,
    };
  }

  confirmDiscardSubagentEditing() {
    this.subagentEditing.showDiscardConfirm = false;
    this.exitSubagentEdit();
  }

  closeSubagentDiscardDialog() {
    this.subagentEditing.showDiscardConfirm = false;
  }

  // This will be called by SubagentSection when delete is needed
  private deleteSubagentCallback: ((id: string) => void) | null = null;

  setDeleteSubagentCallback(callback: (id: string) => void) {
    this.deleteSubagentCallback = callback;
  }

  requestDeleteCurrentSubagent() {
    if (this.subagentEditing.isBuiltin) return;
    // Only allow deletion when editing an existing subagent
    if (!this.subagentEditing.editingId || !this.deleteSubagentCallback) return;

    // Call the delete callback with the current editing ID
    this.deleteSubagentCallback(this.subagentEditing.editingId);
  }

  async saveSubagent() {
    if (this.subagentEditing.saving) return;

    try {
      this.subagentEditing.saving = true;
      const name = this.subagentEditing.form.name.trim();
      const description = this.subagentEditing.form.description.trim();
      const prompt = this.subagentEditing.form.prompt.trim();
      // If the user did not explicitly change the model selector during this
      // edit session, persist the original `rawModel` so Eco-mode display
      // alignment never silently overwrites a non-Eco configuration.
      const modelTouched =
        this.subagentEditing.form.model !== this.subagentEditing.initialForm.model;
      const model = modelTouched
        ? this.subagentEditing.form.model
        : (this.subagentEditing.rawModel ?? this.subagentEditing.form.model);

      if (!this.subagentEditing.isBuiltin && this.subagentNameError) {
        toastController.error({
          title: 'Invalid name',
          description: this.subagentNameError,
        });
        return;
      }

      if (!this.subagentEditing.editingId && this.subagentDescriptionError) {
        toastController.error({
          title: 'Invalid description',
          description: this.subagentDescriptionError,
        });
        return;
      }

      if (!this.subagentEditing.isBuiltin && !prompt) {
        toastController.error({
          title: 'Missing prompt',
          description: 'Prompt is required to save a subagent.',
        });
        return;
      }

      if (this.subagentEditing.editingId) {
        await ipcService.subagents.update(this.subagentEditing.editingId, {
          name,
          description,
          content: prompt,
          color: this.subagentEditing.currentColor,
          model,
        });
      } else {
        await ipcService.subagents.add({
          name,
          description,
          content: prompt,
          color: this.subagentEditing.currentColor,
          model,
        });
      }

      this.exitSubagentEdit();
    } catch (error) {
      toastController.error({
        title: 'Failed to save subagent',
        error,
      });
    } finally {
      this.subagentEditing.saving = false;
    }
  }

  get isSubagentDirty(): boolean {
    const { form, initialForm } = this.subagentEditing;
    return (
      form.name !== initialForm.name ||
      form.description !== initialForm.description ||
      form.prompt !== initialForm.prompt ||
      form.model !== initialForm.model
    );
  }

  get subagentNameError(): string | null {
    if (this.subagentEditing.isBuiltin) return null;
    const value = this.subagentEditing.form.name.trim();
    if (!value) return 'Name is required';
    if (!SettingsPageViewModel.NAME_PATTERN.test(value)) {
      return 'Only letters, numbers, and hyphens are allowed';
    }
    return null;
  }

  get subagentDescriptionError(): string | null {
    // For builtin subagents, description is readonly and not required to be non-empty
    if (this.subagentEditing.isBuiltin) {
      return null;
    }

    const value = this.subagentEditing.form.description.trim();
    if (!value) {
      return 'Description is required';
    }

    return null;
  }

  get subagentCanSave(): boolean {
    if (this.subagentEditing.editingId) {
      // Edit mode: must have valid changes
      return (
        this.isSubagentDirty &&
        (this.subagentEditing.isBuiltin || !this.subagentNameError) &&
        !this.subagentDescriptionError &&
        (this.subagentEditing.isBuiltin || Boolean(this.subagentEditing.form.prompt.trim()))
      );
    } else {
      // Create mode: must have valid name, description, and prompt
      return (
        !this.subagentNameError &&
        !this.subagentDescriptionError &&
        Boolean(this.subagentEditing.form.prompt.trim())
      );
    }
  }

  get isSubagentEditing(): boolean {
    return this.subagentEditing.mode === 'edit';
  }

  // Method to open mcp.json in IDE
  // async handleOpenMCPInIDE() {
  //   try {
  //     const filePath = await ipcService.file.getVerdentFilePath('mcp.json');
  //     const result = await ipcService.file.openPath(filePath);

  //     if (!result.success) {
  //       // Failed to open file
  //     }
  //   } catch (error) {
  //     // Failed to open file
  //   }
  // }

  // MCP 状态管理 - 委托给全局缓存服务

  async refreshFor(name: string) {
    await mcpCacheService.refreshServer(name);
  }

  toggleExpanded(name: string) {
    if (this.expanded.has(name)) {
      this.expanded.delete(name);
    } else {
      this.expanded.add(name);
    }
  }

  isExpanded(name: string): boolean {
    return this.expanded.has(name);
  }

  getVisibleUserMCPServers(): Array<[string, MCPServer]> {
    return Object.entries(this.mcpConfig.mcpServers ?? {});
  }

  isLoadingTools(name: string): boolean {
    return mcpCacheService.isLoadingTools(name);
  }

  getMCPStatus(name: string): MCPCheckItem | null {
    return mcpCacheService.getMCPStatus(name);
  }

  getMCPAuthState(name: string): MCPAuthState | null {
    return mcpCacheService.getMCPAuthState(name);
  }

  getToolsCount(name: string): number {
    return mcpCacheService.getToolsCount(name);
  }

  isAuthenticating(name: string): boolean {
    return mcpCacheService.isAuthenticating(name);
  }

  async startAuthFor(name: string) {
    await mcpCacheService.startAuth(name);
  }

  async logoutFor(name: string) {
    await mcpCacheService.logout(name);
  }

  // 重写切换服务器方法，在状态变更后刷新状态
  async toggleMCPServer(serverName: string, enabled: boolean) {
    const servers = this.mcpConfig.mcpServers;
    // A stale toggle must never synthesize an executable from a server label.
    if (!servers || !Object.hasOwn(servers, serverName)) return;
    const newConfig = {
      ...this.mcpConfig,
      mcpServers: { ...servers, [serverName]: { ...servers[serverName], enabled } },
    };

    this.mcpConfig = newConfig;

    // Update enabledMCPServers set based on enabled property
    this.enabledMCPServers = new Set(
      Object.entries(newConfig.mcpServers)
        .filter(([_, config]) => config.enabled !== false)
        .map(([name, _]) => name),
    );

    // Auto-save on toggle
    await this.saveMCPConfig(newConfig);

    // 状态变更后刷新该服务器的状态或清除缓存
    if (enabled) {
      mcpCacheService.refreshServer(serverName);
    } else {
      // 如果禁用了服务器，清除其缓存
      mcpCacheService.clearServerCache(serverName);
      this.expanded.delete(serverName);
    }
  }

  // 重写更新服务器方法，在配置变更后刷新状态
  async updateMCPServer(oldName: string, newName: string, config: MCPServer) {
    // 原有的更新逻辑
    const newConfig = { ...this.mcpConfig };
    if (!newConfig.mcpServers) {
      newConfig.mcpServers = {};
    }

    // If name changed, delete old and add new
    if (newName !== oldName) {
      delete newConfig.mcpServers[oldName];
      // Preserve the enabled state when updating
      const currentEnabled = this.mcpConfig.mcpServers?.[oldName]?.enabled;
      newConfig.mcpServers[newName] = {
        ...config,
        enabled: config.enabled !== undefined ? config.enabled : currentEnabled,
      };

      // Update enabled servers set
      const newEnabledServers = new Set(this.enabledMCPServers);
      if (newEnabledServers.has(oldName)) {
        newEnabledServers.delete(oldName);
        newEnabledServers.add(newName);
      }
      this.enabledMCPServers = newEnabledServers;

      // 清除旧名称的缓存
      mcpCacheService.clearServerCache(oldName);
      this.expanded.delete(oldName);
    } else {
      // Preserve the enabled state when updating without name change
      const currentEnabled = this.mcpConfig.mcpServers?.[oldName]?.enabled;
      newConfig.mcpServers[oldName] = {
        ...config,
        enabled: config.enabled !== undefined ? config.enabled : currentEnabled,
      };
    }

    this.mcpConfig = newConfig;

    // Auto-save after edit
    await this.saveMCPConfig(newConfig);

    // 配置变更后刷新状态
    const finalName = newName !== oldName ? newName : oldName;
    const isEnabled = this.enabledMCPServers.has(finalName);
    if (isEnabled) {
      mcpCacheService.refreshServer(finalName);
    }
  }

  // Toast notification methods
  showSuccessToast(message: string) {
    toastController.success({ title: message });
  }

  showErrorToast(message: string) {
    toastController.error({ title: message });
  }
}
