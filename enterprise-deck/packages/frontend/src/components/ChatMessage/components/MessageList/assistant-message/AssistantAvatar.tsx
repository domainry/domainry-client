import { memo, type ReactNode } from 'react';

import type { AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import { useTheme } from '@/components/ThemeContext';
import { VerdentCircleColorIcon, VerdentCircleDarkColorIcon } from '@/generated/icons';
import { getModelIcon } from '@/utils/modelIconMapping';
import type { AgentModelIcon } from '@verdent/main/types';

interface AssistantAvatarProps {
  name?: string;
  avatarColor?: AvatarColor | 'custom';
  customAvatar?: string;
  showName?: boolean;
  size?: number;
  nameClassName?: string;
  modelIcon?: AgentModelIcon;
  channelIcon?: ReactNode;
  animated?: boolean;
  useWebp?: boolean;
}

const DefaultAssistantAvatarIcon = memo(function DefaultAssistantAvatarIcon({
  size,
}: {
  size: number;
}) {
  const { theme } = useTheme();

  if (theme === 'light') {
    return (
      <VerdentCircleColorIcon className='w-full h-full' style={{ width: size, height: size }} />
    );
  }
  return (
    <VerdentCircleDarkColorIcon className='w-full h-full' style={{ width: size, height: size }} />
  );
});

export const AssistantAvatar = memo(function AssistantAvatar({
  name,
  avatarColor,
  customAvatar,
  showName = true,
  size = 24,
  nameClassName,
  modelIcon,
  channelIcon,
  animated = true,
  useWebp = false,
}: AssistantAvatarProps) {
  const renderIcon = () => {
    if (channelIcon) {
      return (
        <span style={{ width: size, height: size, display: 'inline-flex' }}>
          {channelIcon}
        </span>
      );
    }
    if (modelIcon) {
      const ModelIcon = getModelIcon(modelIcon);
      return (
        <span style={{ width: size, height: size, display: 'inline-flex' }}>
          <ModelIcon className='w-full h-full' />
        </span>
      );
    }
    if (avatarColor === 'custom' && customAvatar) {
      return (
        <img
          src={customAvatar}
          alt='avatar'
          className='rounded-full object-cover'
          style={{ width: size, height: size }}
        />
      );
    }
    if (avatarColor && avatarColor !== 'custom') {
      return <PresetAvatar avatar={avatarColor} size={size} className='rounded-full object-cover' />;
    }
    return <DefaultAssistantAvatarIcon size={size} />;
  };

  return (
    <div className='flex items-center gap-1'>
      {renderIcon()}
      {showName && (
        <div className={nameClassName ?? 'text-[13px] font-[800] text-clear-900'}>
          {name ?? 'Verdent'}
        </div>
      )}
    </div>
  );
});
