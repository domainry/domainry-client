import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Checkbox, Switch } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import { toastController } from '@/components/Toast';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import { appController } from '../../models/AppController';
import { DesktopUpdateSettings } from './DesktopUpdateSettings';
import { EnterpriseSection } from './EnterpriseSection';
import { LanguageSelector } from './LanguageSelector';
import type { GeneralUpdateMode } from './logGeneral';
import {
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsGroup,
} from './SettingsComponents';
import { SettingsPageViewModel } from './SettingsPageViewModel';
import { ThemeSelector } from './ThemeSelector';
import { useDesktopUpdater } from './useDesktopUpdater';
import { useGeneralTelemetry } from './useGeneralTelemetry';

interface GeneralSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const GeneralSection = observer(({ settingsPageVM }: GeneralSectionProps) => {
  useLingui();
  const { publicAutoUpdate } = useProductCapabilities();
  const desktopUpdater = useDesktopUpdater(publicAutoUpdate);

  const { logClick } = useGeneralTelemetry({
    settingsPageVM,
    currentVersion: desktopUpdater.currentVersion,
    updateVersion: desktopUpdater.latestVersion,
  });

  const handleNotificationSystemEnabledChange = async (value: boolean) => {
    try {
      await appController.updateSettings({ notificationSystemEnabled: value });
    } catch (error) {
      toastController.error({
        title: t`Failed to save system notification setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };

  const handleNotificationInAppEnabledChange = async (value: boolean) => {
    try {
      await appController.updateSettings({ notificationInAppEnabled: value });
    } catch (error) {
      toastController.error({
        title: t`Failed to save in-app notification setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };

  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      {/* Appearance module: theme + language */}
      <SettingsGroup title={<Trans>Appearance</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={<Trans>Theme</Trans>}
            description={<Trans>Light, dark, or follow the system</Trans>}
          >
            <ThemeSelector onModeChange={appearance => logClick('appearance', { appearance })} />
          </SettingsCardRow>
          <SettingsCardDivider />
          <SettingsCardRow
            className='settings-card-row--stack'
            label={<Trans>Language</Trans>}
            description={<Trans>Choose the interface language</Trans>}
          >
            <LanguageSelector onLocaleChange={language => logClick('language', { language })} />
          </SettingsCardRow>
        </SettingsCard>
      </SettingsGroup>

      {/* Updates module */}
      {publicAutoUpdate && (
        <DesktopUpdateSettings
          controller={desktopUpdater}
          updateMode={settingsPageVM.config?.updateMode ?? 'auto'}
          onUpdateModeChange={(mode: GeneralUpdateMode) => {
            logClick('update_mode', { updateMode: mode });
            settingsPageVM.updateUpdateMode(mode).catch(error => {
              console.error('[GeneralSection] updateUpdateMode failed:', error);
            });
          }}
          onCheckForUpdates={() => {
            logClick('check_update');
            void desktopUpdater.checkForUpdates();
          }}
          onInstallUpdate={() => {
            logClick('restart_to_update');
            void desktopUpdater.installUpdate();
          }}
        />
      )}

      {/* Preferences module: notifications + smart suggestions + memory optimization + keep app active */}
      <SettingsGroup title={<Trans>Preferences</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={<Trans>Task completion notifications</Trans>}
            description={<Trans>Choose how Verdent notifies you when a task finishes</Trans>}
          >
            <div className='flex flex-wrap items-center gap-5'>
              <Checkbox
                size={18}
                color='success'
                isSelected={appController.settings?.notificationSystemEnabled ?? false}
                onValueChange={handleNotificationSystemEnabledChange}
              >
                <Trans>System notification</Trans>
              </Checkbox>
              <Checkbox
                size={18}
                color='success'
                isSelected={appController.settings?.notificationInAppEnabled ?? false}
                onValueChange={handleNotificationInAppEnabledChange}
              >
                <Trans>In-app notification</Trans>
              </Checkbox>
            </div>
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Enable smart suggestions</Trans>}
            description={
              <Trans>
                Recommends next steps to keep you in control and moving fast with Claude Haiku 4.5.
              </Trans>
            }
          >
            <Switch
              isSelected={settingsPageVM.config?.smartSuggestionsEnabled ?? true}
              onValueChange={value => {
                logClick('smart_suggestions', { smartSuggestionsEnabled: value });
                settingsPageVM.updateSmartSuggestionsEnabled(value);
              }}
              size='sm'
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Memory optimization</Trans>}
            description={
              <Trans>
                Automatically summarize and organize memories daily to improve memory performance.
              </Trans>
            }
          >
            <Switch
              isSelected={settingsPageVM.config?.memoryOptimizationEnabled ?? false}
              onValueChange={value => settingsPageVM.updateMemoryOptimizationEnabled(value)}
              size='sm'
            />
          </SettingsCardRow>

          {(
            <>
              <SettingsCardDivider />
              <SettingsCardRow
                label={<Trans>Keep app active</Trans>}
                description={<Trans>Keep your computer awake while Verdent is running.</Trans>}
              >
                <Switch
                  isSelected={settingsPageVM.config?.keepAppActiveEnabled ?? false}
                  onValueChange={value => {
                    logClick('keep_app_active', { keepAppActiveEnabled: value });
                    settingsPageVM.updateKeepAppActiveEnabled(value);
                  }}
                  size='sm'
                />
              </SettingsCardRow>
            </>
          )}
        </SettingsCard>
      </SettingsGroup>

      <EnterpriseSection />
    </div>
  );
});
