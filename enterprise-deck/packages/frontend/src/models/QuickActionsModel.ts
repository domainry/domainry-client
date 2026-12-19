import { makeAutoObservable, observable, runInAction } from 'mobx';
import {
  localizeQuickActions,
  type NewTaskQuickAction,
  type RawNewTaskQuickAction,
  RAW_QUICK_ACTIONS_DEMO,
} from '@/components/QuickActions/quickActionsConfig';
import { ipcService } from '@/services/IPCService';
import { getActiveLocale } from '@/services/i18n/locales';

export class QuickActionsModel {
  private remoteActions: RawNewTaskQuickAction[] | null = null;
  private startupLoad: Promise<void> | null = null;

  constructor() {
    makeAutoObservable<this, 'remoteActions' | 'startupLoad'>(this, {
      actions: false,
      remoteActions: observable.ref,
      startupLoad: false,
    });
  }

  get actions(): NewTaskQuickAction[] {
    return localizeQuickActions(
      this.remoteActions?.length ? this.remoteActions : RAW_QUICK_ACTIONS_DEMO,
      getActiveLocale(),
    );
  }

  loadOnStartup(): Promise<void> {
    if (this.startupLoad) return this.startupLoad;
    this.startupLoad = this.load();
    return this.startupLoad;
  }

  private async load(): Promise<void> {
    try {
      const remoteActions =
        (await ipcService.appConfig.getLatestQuickActions()) as RawNewTaskQuickAction[];
      if (remoteActions.length > 0) {
        runInAction(() => {
          this.remoteActions = remoteActions;
        });
      }
    } catch (error) {
      console.warn('[QuickActions] startup config load failed, using local fallback:', error);
    }
  }
}

export const quickActionsModel = new QuickActionsModel();
