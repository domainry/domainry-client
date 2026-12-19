import { useLingui } from '@lingui/react';
import { Switch } from '@verdent/design/v2';
import type { ComposioIntegrationItem } from '@verdent/shared';
import { getPluginDescription } from '../SettingsPage/pluginDescriptionI18n';
import { getPluginDisplayName, getPluginIcon } from '../SettingsPage/pluginConstants';
import { useTheme } from '../ThemeContext';

export interface ManagerPlugin extends ComposioIntegrationItem {
  enabled: boolean;
}

interface ManagerPluginCardProps {
  plugin: ManagerPlugin;
  onToggle: (value: boolean) => void;
}

export function ManagerPluginCard({ plugin, onToggle }: ManagerPluginCardProps) {
  const { i18n } = useLingui();
  const { theme } = useTheme();
  const iconSrc = getPluginIcon(plugin, theme);
  const displayName = getPluginDisplayName(plugin);
  const description = getPluginDescription(plugin, i18n);

  return (
    <div className='flex min-w-0 items-center gap-2 overflow-hidden rounded-[4px] border border-black-clear-4-v2 bg-background-feed-AI-background-v2 p-2'>
      <div className='flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-transparent'>
        {iconSrc ? (
          <img src={iconSrc} alt={displayName} className='h-full w-full object-contain' />
        ) : (
          <div className='flex h-full w-full items-center justify-center text-[12px] font-semibold text-black-clear-85-v2'>
            {displayName.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className='min-w-0 flex-1'>
        <p className='truncate text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>
          {displayName}
        </p>
        <p className='truncate text-[12px] leading-[18px] text-black-clear-55-v2'>
          {description}
        </p>
      </div>
      <Switch size='sm' isSelected={plugin.enabled} onValueChange={onToggle} />
    </div>
  );
}
