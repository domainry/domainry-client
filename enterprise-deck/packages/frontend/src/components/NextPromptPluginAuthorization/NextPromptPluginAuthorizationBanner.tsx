import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { getPluginDisplayName, getPluginIcon } from '@/components/SettingsPage/pluginConstants';
import { useTheme } from '@/components/ThemeContext';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import { nextPromptPluginAuthorizationController } from './nextPromptPluginAuthorization';

interface NextPromptPluginAuthorizationBannerProps {
  sessionId: string;
  className?: string;
}

export const NextPromptPluginAuthorizationBanner = observer(
  function NextPromptPluginAuthorizationBanner({
    sessionId,
    className = '',
  }: NextPromptPluginAuthorizationBannerProps) {
    const { hostedIntegrationService } = useProductCapabilities();
    const { theme } = useTheme();
    const pending = nextPromptPluginAuthorizationController.getPending(sessionId);
    const requestId = pending?.requestId;

    useEffect(() => {
      if (!requestId) return;
      return () => {
        nextPromptPluginAuthorizationController.cancel(sessionId, requestId);
      };
    }, [requestId, sessionId]);

    if (!hostedIntegrationService || !pending) return null;

    const displayName = getPluginDisplayName(pending.plugin);
    const icon = getPluginIcon(pending.plugin, theme);
    const isAuthenticating = pending.status === 'authenticating';
    const isFailed = pending.status === 'failed';

    return (
      <div
        data-testid='next-prompt-plugin-authorization-banner'
        className={`mb-[6px] flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-4 py-3 shadow-[0_2px_6px_rgba(13,13,13,0.06)] ${className}`}
        aria-live='polite'
      >
        <div className='flex min-w-[180px] flex-1 items-center gap-3'>
          <div className='flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[6px]'>
            {icon ? (
              <img src={icon} alt='' className='h-full w-full object-contain' />
            ) : (
              <span className='text-[12px] font-semibold text-black-clear-85-v2'>
                {displayName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <p className='min-w-0 text-[13px] leading-5 text-black-clear-85-v2'>
            {isFailed ? (
              <Trans>Authorization failed for {displayName}. Try again.</Trans>
            ) : isAuthenticating ? (
              <Trans>Waiting for {displayName} authorization to finish...</Trans>
            ) : (
              <Trans>
                Connect with {displayName}. Enables the agent to use this integration.
              </Trans>
            )}
          </p>
        </div>
        <div className='ml-auto flex shrink-0 items-center gap-2'>
          <button
            type='button'
            onClick={() => nextPromptPluginAuthorizationController.skip(sessionId)}
            className='rounded-[8px] bg-black-clear-4-v2 px-4 py-2 text-[13px] leading-5 text-black-clear-85-v2 transition-colors hover:bg-black-clear-6-v2'
          >
            <Trans>Skip</Trans>
          </button>
          <button
            type='button'
            disabled={isAuthenticating}
            onClick={() => {
              void nextPromptPluginAuthorizationController.authenticate(sessionId);
            }}
            className='rounded-[8px] bg-black-clear-85-v2 px-4 py-2 text-[13px] leading-5 text-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-55'
          >
            {isAuthenticating ? (
              <Trans>Authenticating...</Trans>
            ) : isFailed ? (
              <Trans>Retry</Trans>
            ) : (
              <Trans>Authenticate</Trans>
            )}
          </button>
        </div>
      </div>
    );
  },
);
