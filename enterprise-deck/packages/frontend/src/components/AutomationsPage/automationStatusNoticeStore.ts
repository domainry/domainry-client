import { makeAutoObservable, runInAction } from 'mobx';
import { ipcEvent, ipcService } from '../../services/IPCService';

export type AutomationExecutionNoticeStatus = 'done' | 'failed' | 'miss';

class AutomationStatusNoticeStore {
  status: AutomationExecutionNoticeStatus | undefined = undefined;

  constructor() {
    makeAutoObservable(this);
    // Cloud Web 模式下不走桌面端 IPC 通知链路

    void this.hydrate();
    ipcEvent.on('automations:execution-finished', (_event, event) => {
      this.recordExecution(event.status);
    });
  }

  private async hydrate(): Promise<void> {
    const notice = await ipcService.automations.getExecutionNotice();
    if (!notice?.status) return;
    runInAction(() => this.recordExecution(notice.status!));
  }

  recordExecution(status: AutomationExecutionNoticeStatus): void {
    if (status === 'failed' || status === 'miss') {
      this.status = status;
      return;
    }
    if (!this.status) this.status = 'done';
  }

  acknowledge(): void {
    this.status = undefined;

    void ipcService.automations.clearExecutionNotice();
  }
}

export const automationStatusNoticeStore = new AutomationStatusNoticeStore();
