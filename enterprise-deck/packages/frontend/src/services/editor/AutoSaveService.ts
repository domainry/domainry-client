import { BaseService } from '@verdent/service-store-sdk';
import { autorun } from 'mobx';
import type { EditorService } from './EditorService';
import type { EditorGroupService } from './EditorGroupService';
import { TextEditorModel } from './TextEditorModel';
import { SideBySideEditorInput } from './SideBySideEditorInput';
import { FileEditorInput } from './FileEditorInput';

export interface AutoSaveConfiguration {
  enabled: boolean;
  delay: number;
}

const DEFAULT_DELAY = 1000;

interface ScheduledSave {
  timeoutId: ReturnType<typeof setTimeout> | null;
  promise: Promise<void> | null;
}

export class AutoSaveService extends BaseService {
  private readonly scheduledSaves = new Map<string, ScheduledSave>();
  private readonly disposers: Array<() => void> = [];

  constructor(
    private readonly editorService: EditorService,
    private readonly editorGroupService: EditorGroupService,
    private config: AutoSaveConfiguration,
  ) {
    super();
  }

  configure(config: Partial<AutoSaveConfiguration>): void {
    this.config = {
      enabled: config.enabled ?? this.config.enabled,
      delay: config.delay ?? this.config.delay ?? DEFAULT_DELAY,
    };
  }

  registerGroup(groupId = 'default'): void {
    const group = this.editorService.getOrCreateGroup(groupId);

    const disposer = autorun(() => {
      if (!this.config.enabled) {
        return;
      }

      group.tabs.forEach(tabState => {
        let input = tabState.input;

        // 处理 SideBySideEditorInput (包括 DiffEditorInput)
        // 只保存 primary 侧 (右侧 - 可编辑的一侧)
        if (input instanceof SideBySideEditorInput) {
          input = input.primary;
        }

        // 只处理 FileEditorInput，检查 model 类型
        if (!(input instanceof FileEditorInput)) {
          return;
        }

        const model = input.model;
        if (!(model instanceof TextEditorModel)) {
          return;
        }
        const key = `${groupId}:${model.filePath}`;

        if (!model.isDirty) {
          const scheduled = this.scheduledSaves.get(key);
          if (scheduled?.timeoutId) {
            clearTimeout(scheduled.timeoutId);
          }
          this.scheduledSaves.delete(key);
          return;
        }

        const existing = this.scheduledSaves.get(key);
        if (existing?.promise) {
          return;
        }

        const timeoutId = setTimeout(() => {
          const pending = this.scheduledSaves.get(key);
          if (!pending) {
            return;
          }

          const promise = this.editorGroupService
            .saveFileByInput(model.resource, groupId)
            .catch(error => {
              console.error('Auto-save failed:', error);
            })
            .finally(() => {
              const current = this.scheduledSaves.get(key);
              if (current?.promise === promise) {
                this.scheduledSaves.delete(key);
              }
            });

          this.scheduledSaves.set(key, { timeoutId: null, promise });
        }, this.config.delay ?? DEFAULT_DELAY);

        this.scheduledSaves.set(key, { timeoutId, promise: null });
      });
    });

    this.disposers.push(disposer);
  }

  override dispose(): void {
    this.disposers.forEach(disposer => {
      try {
        disposer();
      } catch {
        // ignore
      }
    });
    this.disposers.length = 0;

    this.scheduledSaves.forEach(entry => {
      if (entry.timeoutId) {
        clearTimeout(entry.timeoutId);
      }
    });
    this.scheduledSaves.clear();

    super.dispose();
  }
}
