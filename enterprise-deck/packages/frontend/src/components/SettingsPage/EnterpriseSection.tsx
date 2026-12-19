import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, Input } from '@verdent/design/v2';
import { useEffect, useState } from 'react';
import { enterpriseIdentityModel } from '../../models/EnterpriseIdentityModel';
import { ipcService } from '../../services/IPCService';
import {
  SettingsCard,
  SettingsCardRow,
  SettingsGroup,
  settingsInputClassNames,
  settingsOutlineButtonClass,
} from './SettingsComponents';

type EnterpriseState = Awaited<ReturnType<typeof ipcService.enterprise.state>>;

export function EnterpriseSection() {
  useLingui();
  const [origin, setOrigin] = useState('');
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const current = await enterpriseIdentityModel.load({ force: true, refreshSignedOut: true });
    setOrigin(current.origin ?? '');
    setEditing(!current.origin);
  };

  useEffect(() => {
    void load().catch(caught => {
      setError(caught instanceof Error ? caught.message : t`Unable to load Enterprise settings`);
    });
  }, []);

  const run = async (action: () => Promise<EnterpriseState>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setOrigin(next.origin ?? origin);
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t`Enterprise request failed`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='flex w-full flex-col gap-6 pb-5'>
      {error && (
        <div
          role='alert'
          className='rounded-[10px] border border-status-error-error-clear-20-v2 bg-status-error-error-clear-6-v2 px-4 py-3 text-[13px] leading-5 text-status-error-error-v2'
        >
          {error}
        </div>
      )}

      <SettingsGroup title={<Trans>Enterprise connection</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            className='settings-card-row--stack'
            label={<Trans>Enterprise address</Trans>}
            description={
              <Trans>
                Deck uses this HTTP or HTTPS origin for Enterprise sign-in and managed model
                requests. Model provider secrets remain on the Enterprise server.
              </Trans>
            }
          >
            <div className='flex items-center justify-end gap-2'>
              <Input
                className='w-[360px] max-w-full'
                classNames={settingsInputClassNames}
                aria-label={t`Verdent Enterprise address`}
                placeholder='https://enterprise.example.com'
                value={origin}
                onValueChange={setOrigin}
                isDisabled={busy}
                isReadOnly={!editing}
              />
              <Button
                size='sm'
                variant='secondary'
                className={settingsOutlineButtonClass}
                isDisabled={busy || (editing && !origin.trim())}
                onPress={() => {
                  if (!editing) {
                    setEditing(true);
                    return;
                  }
                  void run(() =>
                    enterpriseIdentityModel.configure({
                      origin,
                    }),
                  );
                }}
              >
                {editing ? <Trans>Save</Trans> : <Trans>Edit</Trans>}
              </Button>
            </div>
          </SettingsCardRow>
        </SettingsCard>
      </SettingsGroup>
    </div>
  );
}
