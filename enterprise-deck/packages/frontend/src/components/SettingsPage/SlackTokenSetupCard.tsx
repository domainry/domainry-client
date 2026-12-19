import { t } from '@lingui/core/macro';
import { Button } from '@verdent/design';
import { Input } from '@verdent/design/v2';
import { ExternalLink } from 'lucide-react';
import slackTokenGuideImage from '../../assets/slack-app-configuration-tokens.svg';

export interface SlackTokenSetupStatus {
  configured?: boolean;
  has_access_token?: boolean;
  has_refresh_token?: boolean;
  access_token?: string;
  refresh_token?: string;
}

interface SlackTokenSetupCardProps {
  status?: SlackTokenSetupStatus | null;
  accessToken: string;
  refreshToken: string;
  saving: boolean;
  onTokenChange: (patch: Partial<{ accessToken: string; refreshToken: string }>) => void;
  onSaveToken: () => void;
  onClose?: () => void;
}

const maskSecret = (value?: string, configured?: boolean) => {
  if (value) return '*'.repeat(Math.min(Math.max(value.length, 8), 12));
  return configured ? '**********' : '';
};

export function SlackTokenSetupCard({
  status,
  accessToken,
  refreshToken,
  saving,
  onTokenChange,
  onSaveToken,
  onClose,
}: SlackTokenSetupCardProps) {
  const configured = Boolean(status?.configured);
  const canSaveToken = Boolean(accessToken.trim() || refreshToken.trim());

  return (
    <div className='rounded-2xl border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 p-5'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <div className='text-[15px] font-semibold text-black-clear-85-v2'>Token setup</div>
          <div className='mt-1 text-[13px] leading-5 text-black-clear-45-v2'>
            {configured
              ? 'Review or update the Slack App Configuration tokens used for automatic bot creation.'
              : 'Add Slack App Configuration tokens before creating Slack bots.'}
          </div>
        </div>
        {configured && onClose && (
          <button
            type='button'
            className='text-black-clear-45-v2 transition-colors hover:text-black-clear-85-v2'
            onClick={onClose}
           data-testid='slack-token-setup-card-button'>
            <svg
              className='h-4 w-4'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
            >
              <path d='M18 6 6 18' />
              <path d='m6 6 12 12' />
            </svg>
          </button>
        )}
      </div>

      <div className='mt-5 grid gap-5'>
        <div className='space-y-4 text-[13px] text-black-clear-65-v2'>
          <div className='flex gap-3'>
            <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black-clear-10-v2 text-[12px] font-semibold text-black-clear-65-v2'>
              1
            </span>
            <div>
              <div>
                Open <b>Slack API Apps</b> and create or select the workspace-level app
                configuration, then generate App Configuration Tokens.
              </div>
              <Button
                className='mt-2'
                size='sm'
                variant='bordered'
                onPress={() =>
                  window.open('https://api.slack.com/apps', '_blank', 'noopener,noreferrer')
                }
              >
                <span className='flex items-center gap-1'>
                  Open Slack API
                  <ExternalLink className='h-3.5 w-3.5' />
                </span>
              </Button>
            </div>
          </div>
          <div className='flex gap-3'>
            <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black-clear-10-v2 text-[12px] font-semibold text-black-clear-65-v2'>
              2
            </span>
            <div>
              Generate <b>App Configuration Access Token</b> and <b>Refresh Token</b> from Slack,
              then paste both values here.
            </div>
          </div>
          <div className='overflow-hidden rounded-xl border border-black-clear-6-v2 bg-white'>
            <img
              src={slackTokenGuideImage}
              alt='Slack app configuration tokens location'
              className='w-full'
            />
          </div>
          <details className='rounded-lg border border-black-clear-6-v2 bg-black-clear-4-v2 px-3 py-2'>
            <summary className='cursor-pointer text-[12px] font-medium text-black-clear-65-v2'>
              Prefer manual Slack app creation?
            </summary>
            <div className='mt-2 text-[12px] leading-5 text-black-clear-45-v2'>
              You can still create Slack apps manually in Slack, configure scopes and event
              subscriptions yourself, then connect the bot through the local Channel-style setup.
              Automatic creation is recommended for Cloud Agent bots.
            </div>
          </details>
        </div>

        <div className='space-y-3 rounded-xl border border-black-clear-6-v2 bg-black-clear-4-v2 p-4'>
          <div className='flex items-center justify-between gap-3'>
            <div>
              <div className='text-[13px] font-semibold text-black-clear-85-v2'>
                App configuration tokens
              </div>
              <div className='mt-0.5 text-[12px] text-black-clear-45-v2'>
                Required for automatic Slack bot creation.
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                configured
                  ? 'bg-success/10 text-success'
                  : 'bg-black-clear-6-v2 text-black-clear-45-v2'
              }`}
            >
              {configured ? 'Configured' : 'Required'}
            </span>
          </div>
          <Input
            label={t`App configuration access token`}
            type='password'
            value={accessToken}
            placeholder={maskSecret(status?.access_token, status?.has_access_token)}
            onValueChange={value => onTokenChange({ accessToken: value })}
          />
          <Input
            label={t`App configuration refresh token`}
            type='password'
            value={refreshToken}
            placeholder={maskSecret(status?.refresh_token, status?.has_refresh_token)}
            onValueChange={value => onTokenChange({ refreshToken: value })}
          />
          <div className='flex items-center justify-between pt-1'>
            <div className='flex items-center gap-1.5 text-[13px]'>
              {configured ? (
                <>
                  <span className='text-success'>✓</span>
                  <span className='text-success'>Configured</span>
                </>
              ) : (
                <>
                  <span className='h-2 w-2 rounded-full bg-black-clear-25-v2' />
                  <span className='text-black-clear-45-v2'>Not configured</span>
                </>
              )}
            </div>
            <Button
              size='sm'
              variant='bordered'
              isLoading={saving}
              onPress={onSaveToken}
              isDisabled={!canSaveToken}
            >
              {configured ? 'Update token' : 'Save token'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
