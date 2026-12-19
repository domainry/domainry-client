import type { ReactNode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionModel } from '@/models/SessionModel';

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design', () => ({
  Button: ({ children }: { children?: ReactNode }) => <button type='button'>{children}</button>,
  Modal: () => null,
  ModalBody: ({ children }: { children?: ReactNode }) => <>{children}</>,
  ModalContent: ({ children }: { children?: ReactNode }) => <>{children}</>,
  ModalFooter: ({ children }: { children?: ReactNode }) => <>{children}</>,
  ModalHeader: ({ children }: { children?: ReactNode }) => <>{children}</>,
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    onPress,
  }: {
    children?: ReactNode;
    onPress?: () => void;
  }) => (
    <button type='button' onClick={onPress}>
      {children}
    </button>
  ),
  Input: ({
    value,
    placeholder,
    onValueChange,
  }: {
    value?: string;
    placeholder?: string;
    onValueChange?: (value: string) => void;
  }) => (
    <input
      value={value ?? ''}
      placeholder={placeholder}
      onChange={event => onValueChange?.(event.target.value)}
    />
  ),
  Select: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children?: ReactNode }) => <>{children}</>,
  Textarea: ({
    value,
    placeholder,
    onValueChange,
  }: {
    value?: string;
    placeholder?: string;
    onValueChange?: (value: string) => void;
  }) => (
    <textarea
      value={value ?? ''}
      placeholder={placeholder}
      onChange={event => onValueChange?.(event.target.value)}
    />
  ),
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

vi.mock('@verdent/design/icons', () => ({
  IncreaseIcon: () => null,
  PenLineIcon: () => null,
}));

vi.mock('@/components/SettingsPage/PresetAvatar', () => ({
  DEFAULT_PRESET_AVATAR: 'green',
  normalizePresetAvatarKey: (avatar?: string) => avatar || 'green',
  PRESET_AVATAR_KEYS: ['green', 'purple'],
  PresetAvatar: () => null,
}));

vi.mock('@/models/AppController', () => ({
  appController: { managerSession: { session: undefined } },
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: {
      readManagerPersonalization: vi.fn(),
      readManagerPersonalizationForSession: vi.fn(),
      updateManagerPersonalizationForSession: vi.fn(),
    },
  },
}));

vi.mock('@/components/Toast', () => ({
  toastController: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('./AvatarPickerModal', () => ({
  AvatarPickerModal: () => null,
}));

vi.mock('./logManagerConfig', () => ({
  logManagerConfigClick: vi.fn(),
}));

import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';
import { IdentityTabContent } from './IdentityTabContent';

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

describe('IdentityTabContent', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.mocked(ipcService.file.readManagerPersonalizationForSession).mockReset();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('does not render a stale read after a newer personalization event', async () => {
    const sessionId = 'identity-panel-race';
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

    await act(async () => {
      root.render(
        <IdentityTabContent
          session={{ id: sessionId, name: 'Old' } as unknown as SessionModel}
        />,
      );
    });

    await act(async () => {
      personalizationStore.applySessionConfig({
        sessionId,
        roleName: freshSnapshot.roleName,
        avatar: freshSnapshot.avatar,
        customAvatar: freshSnapshot.customAvatar,
        description: freshSnapshot.description,
        userProfile: freshSnapshot.userProfile,
      });
      resolveStaleSnapshot?.(staleSnapshot);
    });

    expect(ipcService.file.readManagerPersonalizationForSession).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLInputElement>('input[placeholder="Manager"]')?.value).toBe(
      'New',
    );
    expect(container.textContent).not.toContain('Old description');
  });
});
