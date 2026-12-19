import { memo } from 'react';

import agentAvatar1 from '@/assets/avatars/personalization/agent-avatar-1.jpg';
import agentAvatar2 from '@/assets/avatars/personalization/agent-avatar-2.jpg';
import agentAvatar3 from '@/assets/avatars/personalization/agent-avatar-3.jpg';
import agentAvatar4 from '@/assets/avatars/personalization/agent-avatar-4.jpg';
import agentAvatar5 from '@/assets/avatars/personalization/agent-avatar-5.jpg';
import agentAvatar6 from '@/assets/avatars/personalization/agent-avatar-6.jpg';
import agentAvatar7 from '@/assets/avatars/personalization/agent-avatar-7.jpg';
import agentAvatar8 from '@/assets/avatars/personalization/agent-avatar-8.jpg';
import agentAvatar9 from '@/assets/avatars/personalization/agent-avatar-9.jpg';

export type PresetAvatarKey =
  | 'green'
  | 'purple'
  | 'blue'
  | 'orange'
  | 'red'
  | 'cyan'
  | 'pink'
  | 'amber'
  | 'violet'
  | 'yellow';

export type AvatarColor = PresetAvatarKey;

export const PRESET_AVATAR_KEYS: PresetAvatarKey[] = [
  'green',
  'purple',
  'blue',
  'orange',
  'red',
  'cyan',
  'pink',
  'amber',
  'violet',
];

export const DEFAULT_PRESET_AVATAR: PresetAvatarKey = 'green';

const avatarSources: Record<PresetAvatarKey, string> = {
  green: agentAvatar3,
  purple: agentAvatar1,
  blue: agentAvatar2,
  orange: agentAvatar4,
  red: agentAvatar5,
  cyan: agentAvatar6,
  pink: agentAvatar7,
  amber: agentAvatar8,
  violet: agentAvatar9,
  yellow: agentAvatar8,
};

export function normalizePresetAvatarKey(value?: string): PresetAvatarKey {
  if (!value) return DEFAULT_PRESET_AVATAR;
  if (PRESET_AVATAR_KEYS.includes(value as PresetAvatarKey)) return value as PresetAvatarKey;
  if (value === 'yellow') return 'amber';
  return DEFAULT_PRESET_AVATAR;
}

interface PresetAvatarProps {
  avatar: AvatarColor | PresetAvatarKey;
  size?: number;
  className?: string;
}

export const PresetAvatar = memo(function PresetAvatar({
  avatar,
  size = 48,
  className,
}: PresetAvatarProps) {
  const key = normalizePresetAvatarKey(avatar);

  return (
    <img
      src={avatarSources[key]}
      alt='avatar'
      width={size}
      height={size}
      className={className ?? 'rounded-full object-cover'}
      style={{ width: size, height: size }}
    />
  );
});
