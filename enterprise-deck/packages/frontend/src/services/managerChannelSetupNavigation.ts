import type { ConfigurableChannelType } from '@/components/HomePage/channelSetupMeta';
import { safeGetStorage, safeRemoveStorage, safeSetStorage } from '@/utils/storage';

const PENDING_MANAGER_CHANNEL_SETUP_STORAGE_KEY = 'pending-manager-channel-setup';

export interface PendingManagerChannelSetupPayload {
  channelType: ConfigurableChannelType;
  action: 'setup';
}

export async function requestManagerChannelSetup({
  channelType,
  isManagerWindow,
  openLocalChannelSetup,
  openManagerWindow,
}: {
  channelType: ConfigurableChannelType;
  isManagerWindow: boolean;
  openLocalChannelSetup: (channelType: ConfigurableChannelType) => void | Promise<void>;
  openManagerWindow: () => Promise<void>;
}): Promise<void> {
  if (isManagerWindow) {
    await openLocalChannelSetup(channelType);
    return;
  }

  safeSetStorage<PendingManagerChannelSetupPayload>(PENDING_MANAGER_CHANNEL_SETUP_STORAGE_KEY, {
    channelType,
    action: 'setup',
  });
  await openManagerWindow();
}

export function consumePendingManagerChannelSetup(): PendingManagerChannelSetupPayload | null {
  const pending = safeGetStorage<PendingManagerChannelSetupPayload | null>(
    PENDING_MANAGER_CHANNEL_SETUP_STORAGE_KEY,
    null,
  );
  safeRemoveStorage(PENDING_MANAGER_CHANNEL_SETUP_STORAGE_KEY);
  return pending;
}
