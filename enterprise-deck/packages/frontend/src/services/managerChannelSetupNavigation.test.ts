import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  consumePendingManagerChannelSetup,
  requestManagerChannelSetup,
} from './managerChannelSetupNavigation';

describe('managerChannelSetupNavigation', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => store.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: vi.fn((key: string) => {
        store.delete(key);
      }),
      clear: vi.fn(() => {
        store.clear();
      }),
    });
  });

  it('在 manager 窗口内直接打开本地引导', async () => {
    const openLocalChannelSetup = vi.fn();
    const openManagerWindow = vi.fn().mockResolvedValue(undefined);

    await requestManagerChannelSetup({
      channelType: 'feishu',
      isManagerWindow: true,
      openLocalChannelSetup,
      openManagerWindow,
    });

    expect(openLocalChannelSetup).toHaveBeenCalledWith('feishu');
    expect(openManagerWindow).not.toHaveBeenCalled();
    expect(consumePendingManagerChannelSetup()).toBeNull();
  });

  it('在 project 窗口内会记录待处理请求并唤起 manager 窗口', async () => {
    const openLocalChannelSetup = vi.fn();
    const openManagerWindow = vi.fn().mockResolvedValue(undefined);

    await requestManagerChannelSetup({
      channelType: 'telegram',
      isManagerWindow: false,
      openLocalChannelSetup,
      openManagerWindow,
    });

    expect(openLocalChannelSetup).not.toHaveBeenCalled();
    expect(openManagerWindow).toHaveBeenCalledTimes(1);
    expect(consumePendingManagerChannelSetup()).toEqual({
      channelType: 'telegram',
      action: 'setup',
    });
    expect(consumePendingManagerChannelSetup()).toBeNull();
  });

});
