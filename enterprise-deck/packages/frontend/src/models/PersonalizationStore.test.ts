import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/SettingsPage/PresetAvatar', () => ({
  DEFAULT_PRESET_AVATAR: 'green',
  normalizePresetAvatarKey: (avatar?: string) => avatar || 'green',
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: {
      readManagerPersonalization: vi.fn(),
      readManagerPersonalizationForSession: vi.fn(),
    },
  },
}));

import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';

const createSnapshot = (roleName: string) => ({
  roleName,
  entryPosition: 'floating' as const,
  avatar: roleName === 'Old' ? 'green' : 'purple',
  customAvatar: '',
  soulContent: `# ${roleName}`,
  description: `${roleName} description`,
  userProfile: {
    nickname: `${roleName} nickname`,
    preferredLanguage: roleName === 'Old' ? 'English' : '中文',
    background: `${roleName} background`,
  },
  avatarFromFallback: false,
});

describe('PersonalizationStore', () => {
  beforeEach(() => {
    vi.mocked(ipcService.file.readManagerPersonalizationForSession).mockReset();
  });

  it('收到更新事件后不会让更早的异步 snapshot 覆盖新身份', async () => {
    const staleSnapshot = createSnapshot('Old');
    const freshSnapshot = createSnapshot('New');
    let resolveStaleSnapshot: ((snapshot: typeof staleSnapshot) => void) | undefined;
    vi.mocked(ipcService.file.readManagerPersonalizationForSession)
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveStaleSnapshot = resolve;
          }),
      )
      .mockResolvedValueOnce(freshSnapshot);

    const loading = personalizationStore.loadSessionPersonalization('manager-race');
    personalizationStore.applySessionConfig({
      sessionId: 'manager-race',
      roleName: freshSnapshot.roleName,
      avatar: freshSnapshot.avatar,
      customAvatar: freshSnapshot.customAvatar,
      description: freshSnapshot.description,
      userProfile: freshSnapshot.userProfile,
    });
    resolveStaleSnapshot?.(staleSnapshot);

    await expect(loading).resolves.toEqual(freshSnapshot);
    expect(ipcService.file.readManagerPersonalizationForSession).toHaveBeenCalledTimes(2);
    expect(personalizationStore.getSessionRoleName('manager-race')).toBe('New');
    expect(personalizationStore.getSessionDescription('manager-race')).toBe('New description');
    expect(personalizationStore.getSessionIdentity('manager-race')?.userProfile).toEqual(
      freshSnapshot.userProfile,
    );
  });
});
