import { beforeEach, describe, expect, it, vi } from 'vitest';
const { getLocalProfile, controller } = vi.hoisted(() => ({
  getLocalProfile: vi.fn(),
  controller: { agentModels: [] as Array<{ key: string; enabled?: boolean; source?: string }> },
}));
vi.mock('../services/IPCService', () => ({ ipcService: { user: { getLocalProfile } } }));
vi.mock('./AppController', () => ({ appController: controller }));
import { LocalProfileModel } from './LocalProfileModel';

describe('local profile startup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    controller.agentModels = [];
  });
  it('initializes concurrent callers through one local IPC without a login cache', async () => {
    getLocalProfile.mockResolvedValue({ id: 'local-test' });
    localStorage.setItem('verdent:auth_cache', JSON.stringify({ isLoggedIn: false }));
    const profile = new LocalProfileModel();
    await Promise.all([profile.init(), profile.init()]);
    expect(getLocalProfile).toHaveBeenCalledTimes(1);
    expect(profile.userId).toBe('local-test');
    expect(profile.isReady).toBe(true);
    expect(localStorage.getItem('verdent:auth_cache')).toBeNull();
  });
  it('can retry a failed startup without claiming readiness', async () => {
    getLocalProfile
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValue({ id: 'local-test' });
    const profile = new LocalProfileModel();
    await expect(profile.init()).rejects.toThrow('database unavailable');
    expect(profile.isReady).toBe(false);
    await profile.init();
    expect(profile.isReady).toBe(true);
  });
});
