import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  state: vi.fn(),
  configure: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: { enterprise: mocks },
}));

import { EnterpriseIdentityModel, isEnterpriseSignedIn } from './EnterpriseIdentityModel';

const signedOut = {
  origin: 'https://enterprise.example.com',
  status: 'signed_out' as const,
  roles: [],
  permissions: [],
};

const signedIn = {
  origin: 'https://enterprise.example.com',
  status: 'signed_in' as const,
  workspaceId: 'workspace-1',
  user: { userId: 'user-1', name: 'Bin Pan', email: 'bin@example.com' },
  roles: [{ key: 'member', label: 'Member' }],
  permissions: ['enterprise.usage.read'],
};

describe('EnterpriseIdentityModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.mockResolvedValue(signedOut);
    mocks.refresh.mockResolvedValue(signedIn);
    mocks.logout.mockResolvedValue(signedOut);
  });

  it('refreshes a configured signed-out account and exposes the authenticated username', async () => {
    const model = new EnterpriseIdentityModel();

    await model.load({ refreshSignedOut: true });

    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(model.signedIn).toBe(true);
    expect(model.displayName).toBe('Bin Pan');
  });

  it('publishes sign-out state to every consumer of the shared model', async () => {
    const model = new EnterpriseIdentityModel();
    mocks.state.mockResolvedValue(signedIn);
    await model.load();

    await model.logout();

    expect(model.signedIn).toBe(false);
    expect(model.displayName).toBe('');
    expect(model.busy).toBe(false);
  });

  it('treats password-change-required as an authenticated Enterprise session', () => {
    expect(
      isEnterpriseSignedIn({
        ...signedIn,
        status: 'password_change_required',
      }),
    ).toBe(true);
  });
});
