import { makeAutoObservable, runInAction } from 'mobx';
import { ipcService } from '../services/IPCService';

export type EnterpriseIdentityState = Awaited<ReturnType<typeof ipcService.enterprise.state>>;

export function isEnterpriseSignedIn(state: EnterpriseIdentityState | null): boolean {
  return state?.status === 'signed_in' || state?.status === 'password_change_required';
}

export class EnterpriseIdentityModel {
  state: EnterpriseIdentityState | null = null;
  busy = false;
  error: string | null = null;
  private initialized = false;
  private loadPromise: Promise<EnterpriseIdentityState> | null = null;

  constructor() {
    makeAutoObservable(this, undefined, { autoBind: true });
  }

  get signedIn(): boolean {
    return isEnterpriseSignedIn(this.state);
  }

  get displayName(): string {
    return this.state?.user?.name || this.state?.user?.email || '';
  }

  async load(
    options: { force?: boolean; refreshSignedOut?: boolean } = {},
  ): Promise<EnterpriseIdentityState> {
    if (this.loadPromise) return this.loadPromise;
    if (this.initialized && !options.force && this.state) return this.state;

    this.loadPromise = (async () => {
      let current = await ipcService.enterprise.state();
      if (options.refreshSignedOut && current.origin && !isEnterpriseSignedIn(current)) {
        current = await ipcService.enterprise.refresh();
      }
      runInAction(() => {
        this.state = current;
        this.error = null;
        this.initialized = true;
      });
      return current;
    })();

    try {
      return await this.loadPromise;
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : 'Unable to load Enterprise account.';
      runInAction(() => {
        this.error = message;
        this.initialized = true;
      });
      throw caught;
    } finally {
      runInAction(() => {
        this.loadPromise = null;
      });
    }
  }

  configure(input: { origin: string }): Promise<EnterpriseIdentityState> {
    return this.run(() => ipcService.enterprise.configure(input));
  }

  login(): Promise<EnterpriseIdentityState> {
    return this.run(() => ipcService.enterprise.login());
  }

  refresh(): Promise<EnterpriseIdentityState> {
    return this.run(() => ipcService.enterprise.refresh());
  }

  logout(): Promise<EnterpriseIdentityState> {
    return this.run(() => ipcService.enterprise.logout());
  }

  private async run(
    action: () => Promise<EnterpriseIdentityState>,
  ): Promise<EnterpriseIdentityState> {
    this.busy = true;
    this.error = null;
    try {
      const next = await action();
      runInAction(() => {
        this.state = next;
        this.initialized = true;
      });
      return next;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Enterprise request failed.';
      runInAction(() => {
        this.error = message;
      });
      throw caught;
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}

export const enterpriseIdentityModel = new EnterpriseIdentityModel();
