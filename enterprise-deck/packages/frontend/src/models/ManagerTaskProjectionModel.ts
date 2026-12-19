import { makeAutoObservable } from 'mobx';
import type { TaskBatch } from './ManagerSessionModel';
import type { ManagerSessionModel } from './ManagerSessionModel';

export class ManagerTaskProjectionModel {
  constructor(private readonly managerSession: ManagerSessionModel) {
    makeAutoObservable(this, {
      // @ts-expect-error mobx private access
      managerSession: false,
    });
  }

  get batches(): TaskBatch[] {
    return this.managerSession.allBatches;
  }
}
