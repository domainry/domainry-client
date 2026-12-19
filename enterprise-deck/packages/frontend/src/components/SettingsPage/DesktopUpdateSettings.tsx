import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Progress, Spinner } from '@verdent/design';
import { DownloadAppIcon } from '@verdent/design/icons';
import { Select, SelectItem } from '@verdent/design/v2';

import type { GeneralUpdateMode } from './logGeneral';
import {
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsGroup,
  settingsOutlineButtonClass,
  settingsSelectClassNames,
  settingsSelectListboxProps,
  settingsSelectPopoverProps,
} from './SettingsComponents';
import type { DesktopUpdaterController } from './useDesktopUpdater';

interface DesktopUpdateSettingsProps {
  controller: DesktopUpdaterController;
  updateMode: GeneralUpdateMode;
  onUpdateModeChange: (mode: GeneralUpdateMode) => void;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
}

export function DesktopUpdateSettings({
  controller,
  updateMode,
  onUpdateModeChange,
  onCheckForUpdates,
  onInstallUpdate,
}: DesktopUpdateSettingsProps) {
  const { currentVersion, updateState, downloadProgress, latestVersion } = controller;

  const renderUpdateButton = () => {
    switch (updateState) {
      case 'checking':
        return (
          <Button
            data-testid='settings-update-checking-button'
            size='sm'
            variant='bordered'
            isDisabled
            className={settingsOutlineButtonClass}
          >
            <Spinner
              size='sm'
              color='current'
              className='mr-1'
              classNames={{ wrapper: 'h-3.5 w-3.5' }}
            />
            <Trans>Checking…</Trans>
          </Button>
        );
      case 'available':
        return (
          <Button
            data-testid='settings-update-download-button'
            size='sm'
            variant='bordered'
            onPress={() => void controller.downloadUpdate()}
            className={settingsOutlineButtonClass}
            startContent={<DownloadAppIcon size={16} />}
          >
            <Trans>Download</Trans>
          </Button>
        );
      case 'downloading':
        return (
          <Button
            data-testid='settings-update-cancel-button'
            size='sm'
            variant='bordered'
            onPress={() => void controller.cancelDownload()}
            className={settingsOutlineButtonClass}
          >
            <Trans>Cancel</Trans>
          </Button>
        );
      case 'downloaded':
        return (
          <Button
            data-testid='settings-update-restart-button'
            size='sm'
            onPress={onInstallUpdate}
            className='!h-9 !min-h-9 !px-4 !rounded-[8px] !bg-status-success-success-v2 !text-white !text-[14px] !font-normal'
          >
            <Trans>Restart to update</Trans>
          </Button>
        );
      case 'installing':
        return (
          <Button
            data-testid='settings-update-installing-button'
            size='sm'
            isDisabled
            className='!h-9 !min-h-9 !px-4 !rounded-[8px] !bg-status-success-success-v2 !text-white !text-[14px] !font-normal'
          >
            <Spinner
              size='sm'
              color='current'
              className='mr-1'
              classNames={{ wrapper: 'h-3.5 w-3.5' }}
            />
            <Trans>Preparing to restart…</Trans>
          </Button>
        );
      default:
        return (
          <Button
            data-testid='settings-update-check-button'
            size='sm'
            variant='bordered'
            onPress={onCheckForUpdates}
            className={settingsOutlineButtonClass}
          >
            <Trans>Check for updates</Trans>
          </Button>
        );
    }
  };

  const hasNewVersion =
    !!latestVersion &&
    (updateState === 'available' ||
      updateState === 'downloading' ||
      updateState === 'downloaded' ||
      updateState === 'installing');

  return (
    <SettingsGroup title={<Trans>Updates</Trans>}>
      <SettingsCard>
        <SettingsCardRow
          className='settings-card-row--stack'
          label={<Trans>Update mode</Trans>}
          description={<Trans>Automatic updates are recommended for the latest features</Trans>}
        >
          <Select
            className='w-[244px]'
            size={36}
            placeholder={t`Select update mode`}
            aria-label={t`Update mode`}
            classNames={settingsSelectClassNames}
            popoverProps={settingsSelectPopoverProps}
            listboxProps={settingsSelectListboxProps}
            selectedKeys={new Set([updateMode])}
            onSelectionChange={keys => {
              onUpdateModeChange(Array.from(keys)[0] as GeneralUpdateMode);
            }}
          >
            <SelectItem key='auto' textValue={t`Automatic updates`}>
              <Trans>Automatic updates</Trans>
            </SelectItem>
            <SelectItem key='startup' textValue={t`Check at startup`}>
              <Trans>Check at startup</Trans>
            </SelectItem>
            <SelectItem key='manual' textValue={t`Check manually`}>
              <Trans>Check manually</Trans>
            </SelectItem>
          </Select>
        </SettingsCardRow>

        <SettingsCardDivider />

        <div className='flex items-center gap-2.5'>
          <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
            <div className='text-[14px] leading-[22px] text-black-clear-85-v2'>
              <Trans>Current version</Trans>
            </div>
            <div className='flex items-center gap-1.5 text-[12px] leading-[18px] text-black-clear-45-v2'>
              {hasNewVersion ? (
                <>
                  <span>{`V ${currentVersion ?? ''} - V ${latestVersion}`}</span>
                  <span className='rounded-[6px] bg-status-success-success-transparent-v2 px-1.5 py-px text-status-success-success-v2'>
                    {updateState === 'downloaded' || updateState === 'installing' ? (
                      <Trans>Ready to install</Trans>
                    ) : (
                      <Trans>Update available</Trans>
                    )}
                  </span>
                </>
              ) : (
                <span>{`V ${currentVersion ?? ''}`}</span>
              )}
            </div>
          </div>
          {updateState === 'downloading' && downloadProgress && (
            <Progress
              aria-label={t`Download progress`}
              value={downloadProgress.percent}
              className='w-[140px] flex-none'
              isIndeterminate={downloadProgress.percent < 0}
              classNames={{
                track: 'h-[12px] rounded-[4px] bg-black-clear-4-v2',
                indicator: '!bg-status-success-success-v2 rounded-[4px]',
              }}
            />
          )}
          <div className='flex-none'>{renderUpdateButton()}</div>
        </div>
      </SettingsCard>
    </SettingsGroup>
  );
}
