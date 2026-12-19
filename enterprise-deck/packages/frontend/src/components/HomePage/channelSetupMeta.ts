import React from 'react';

import {
  DiscordColorIcon,
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
} from '../../generated/icons';
import { DiscordSetupGuide } from '../SettingsPage/DiscordSetupGuide';
import { FeishuSetupGuide } from '../SettingsPage/FeishuSetupGuide';
import { SlackSetupGuide } from '../SettingsPage/SlackSetupGuide';
import { TelegramSetupGuide } from '../SettingsPage/TelegramSetupGuide';
import { LineColorIcon } from './LineColorIcon';

export type ConfigurableChannelType = 'slack' | 'telegram' | 'feishu' | 'discord' | 'line';

export function isConfigurableChannelType(
  channelType: string,
): channelType is ConfigurableChannelType {
  return (
    channelType === 'slack' ||
    channelType === 'telegram' ||
    channelType === 'feishu' ||
    channelType === 'discord' ||
    channelType === 'line'
  );
}

export const CHANNEL_SETUP_META: Record<
  ConfigurableChannelType,
  { icon: React.FC<{ className?: string }>; label: string; guide: React.ReactNode }
> = {
  slack: {
    icon: SlackColorIcon,
    label: 'Slack',
    guide: React.createElement(SlackSetupGuide),
  },
  telegram: {
    icon: TelegramColorIcon,
    label: 'Telegram',
    guide: React.createElement(TelegramSetupGuide),
  },
  feishu: {
    icon: FeishuColorIcon,
    label: 'Feishu',
    guide: React.createElement(FeishuSetupGuide, { idPrefix: 'feishu-setup-meta-' }),
  },
  discord: {
    icon: DiscordColorIcon,
    label: 'Discord',
    guide: React.createElement(DiscordSetupGuide),
  },
  line: {
    icon: LineColorIcon,
    label: 'LINE',
    guide: null,
  },
};
