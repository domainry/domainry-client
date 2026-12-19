import type { UserContext } from '@verdent/main/types';
import { makeAutoObservable, runInAction } from 'mobx';
import { ipcService } from '../services/IPCService';
import { appController } from './AppController';

/** Device-local profile. This model has no account, login or subscription state. */
export class LocalProfileModel {
  userId: string | null = null;
  loading = true;
  private initialization: Promise<void> | undefined;
  constructor() {
    makeAutoObservable(this);
  }
  get isReady(): boolean {
    return !!this.userId;
  }
  get currentContext(): UserContext {
    return { type: 'personal' };
  }
  get isTeamContext(): boolean {
    return false;
  }
  get canSeeByok(): boolean {
    return true;
  }
  get canUseByok(): boolean {
    return true;
  }
  get byokUnavailableReason(): null {
    return null;
  }
  get canAccessAgentFactory(): boolean {
    return true;
  }
  get canAccessInternalChannels(): boolean {
    return true;
  }
  get canAccessWhatsAppChannel(): boolean {
    return true;
  }
  get canAccessDingTalkChannel(): boolean {
    return true;
  }
  get isMultiModelEligible(): boolean {
    return true;
  }

  init(): Promise<void> {
    if (!this.initialization)
      this.initialization = this.initializeProfile().catch(error => {
        this.initialization = undefined;
        throw error;
      });
    return this.initialization;
  }
  private async initializeProfile(): Promise<void> {
    const profile = await ipcService.user.getLocalProfile();
    runInAction(() => {
      this.userId = profile.id;
      this.loading = false;
    });
    try {
      localStorage.removeItem('verdent:auth_cache');
    } catch {
      /* Storage cleanup is best effort. */
    }
  }
  getConfiguredModelOptions(currentModelKey?: string): { model: string } | undefined {
    const model = appController.agentModels.find(candidate => candidate.key === currentModelKey);
    if (!model || model.enabled === false || model.source !== 'byok') return undefined;
    return { model: model.key };
  }
}
