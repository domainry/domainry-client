import { t } from '@lingui/core/macro';
import type { ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import { makeAutoObservable, runInAction } from 'mobx';

import { joinPathSegments } from '../utils/filePath';
import { getUserMessagePlainText } from '../utils/userMessageText';
import { ipcService } from '../services/IPCService';
import { confirmDialog } from '../utils/dialog';

export class DraftProjectModel {
  visible = false;
  defaultDir = '';
  projectName = '';
  projectNameError: string | null = null;
  isGeneratingName = false;
  isValidating = false;
  isCreating = false;
  timestamp: number | null = null;

  pendingChatboxData: ChatboxSendData | null = null;
  pendingSendSource: ChatboxSendSource | null = null;

  multiModel = false;
  selectedMultiModels: string[] = [];
  multiModelThinkLevels: Map<string, number> = new Map();

  private sessionId = '';

  constructor(
    private readonly getModelOptions: (currentModelKey?: string) =>
      | { model: string }
      | undefined = () => undefined,
  ) {
    makeAutoObservable(this);
  }

  async show(
    chatboxData: ChatboxSendData,
    source: ChatboxSendSource,
    multiModelInfo?: {
      multiModel: boolean;
      selectedMultiModels: string[];
      multiModelThinkLevels: Map<string, number>;
    },
  ): Promise<void> {
    this.pendingChatboxData = chatboxData;
    this.pendingSendSource = source;
    this.visible = true;
    this.projectName = '';
    this.projectNameError = null;
    this.isGeneratingName = true;
    this.sessionId = crypto.randomUUID();
    this.timestamp = Date.now();
    this.multiModel = multiModelInfo?.multiModel ?? false;
    this.selectedMultiModels = multiModelInfo?.selectedMultiModels ?? [];
    this.multiModelThinkLevels = multiModelInfo?.multiModelThinkLevels ?? new Map();

    const promptText = this.extractPromptText(chatboxData);

    ipcService.projects.getDefaultProjectDir().then(dir => {
      runInAction(() => {
        this.defaultDir = dir;
      });
    });

    ipcService.projects
      .generateProjectName(
        promptText,
        this.sessionId,
        undefined,
        this.getModelOptions(chatboxData.message.agentModel),
      )
      .then(
        name => {
          runInAction(() => {
            this.projectName = name;
            this.isGeneratingName = false;
          });
        },
        () => {
          runInAction(() => {
            this.projectName = 'new-project';
            this.isGeneratingName = false;
          });
        },
      );
  }

  async hide(force = false): Promise<boolean> {
    if (!force && this.visible && this.pendingChatboxData) {
      const confirmed = await confirmDialog(
        t`Your message will be lost. Are you sure you want to leave?`,
      );
      if (!confirmed) {
        return false;
      }
    }

    this.visible = false;
    this.pendingChatboxData = null;
    this.pendingSendSource = null;
    this.projectName = '';
    this.projectNameError = null;
    this.defaultDir = '';
    this.isGeneratingName = false;
    this.isValidating = false;
    this.isCreating = false;
    this.timestamp = null;
    this.multiModel = false;
    this.selectedMultiModels = [];
    this.multiModelThinkLevels = new Map();
    return true;
  }

  setProjectName(name: string): void {
    this.projectName = name;
    this.projectNameError = null;
  }

  setDefaultDir(dir: string): void {
    this.defaultDir = dir;
    // Clear error when directory changes, as previous validation may no longer apply
    this.projectNameError = null;
  }

  setIsCreating(value: boolean): void {
    this.isCreating = value;
  }

  async validateName(): Promise<boolean> {
    const name = this.projectName.trim();
    if (!name) {
      runInAction(() => {
        this.projectNameError = t`Name is required.`;
      });
      return false;
    }

    this.isValidating = true;
    try {
      // Pass defaultDir to validate against the actual target directory
      const result = await ipcService.projects.validateProjectName(
        name,
        this.defaultDir || undefined,
      );
      runInAction(() => {
        this.isValidating = false;
        if (!result.valid) {
          this.projectNameError = this.mapValidationError(result.error);
        } else {
          this.projectNameError = null;
        }
      });
      return result.valid;
    } catch {
      runInAction(() => {
        this.isValidating = false;
        this.projectNameError = t`Failed to validate name.`;
      });
      return false;
    }
  }

  get fullPath(): string {
    const trimmedName = this.projectName.trim();
    if (!this.defaultDir || !trimmedName) return '';
    return joinPathSegments(this.defaultDir, trimmedName);
  }

  get canCreate(): boolean {
    return (
      !!this.defaultDir &&
      !!this.projectName.trim() &&
      !this.projectNameError &&
      !this.isGeneratingName &&
      !this.isValidating &&
      !this.isCreating
    );
  }

  get isMultiModel(): boolean {
    return this.multiModel && this.selectedMultiModels.length > 1;
  }

  private extractPromptText(data: ChatboxSendData): string {
    return getUserMessagePlainText(data.message, 500);
  }

  private mapValidationError(error: string | null): string | null {
    if (!error) return null;
    if (error === 'NAME_REQUIRED') {
      return t`Name is required.`;
    }
    if (error === 'INVALID_CHARACTERS') {
      return t`Name cannot contain \\ / : * ? " < > | or start/end with space or dot.`;
    }
    if (error === 'NAME_EXISTS') {
      return t`This name is already in use.`;
    }
    return error;
  }
}
