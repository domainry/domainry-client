import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ConnectorsIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { Loader2 } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useState } from 'react';

import { getPluginIcon } from '@/components/SettingsPage/pluginConstants';
import { useTheme } from '@/components/ThemeContext';
import { mcpCacheService } from '@/services/MCPCacheService';

/**
 * 信息流 MCP 未授权卡片（磨砂背景 + Skip / Authenticate）。
 */
const TerminalCompleteIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    width='14'
    height='14'
    viewBox='0 0 14 14'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
  >
    <g clipPath='url(#mcp-auth-complete)'>
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M7 0.65625C10.5036 0.65625 13.3437 3.49644 13.3437 7C13.3437 10.5036 10.5036 13.3437 7 13.3437C3.49644 13.3437 0.65625 10.5036 0.65625 7C0.65625 3.49644 3.49644 0.65625 7 0.65625ZM9.51562 4.7561C9.3999 4.6369 9.21201 4.63678 9.09635 4.7561L6.02759 7.94564L4.90365 6.78467C4.78796 6.66526 4.6001 6.66533 4.48437 6.78467L4.16992 7.10937C4.05438 7.22888 4.05427 7.42288 4.16992 7.54232L5.81738 9.2439C5.86069 9.28859 5.91473 9.3164 5.97062 9.32764C6.00799 9.33511 6.04662 9.33511 6.08398 9.32764C6.13981 9.31639 6.19339 9.28851 6.23665 9.2439L9.83008 5.51375C9.94572 5.39432 9.94561 5.20031 9.83008 5.08081L9.51562 4.7561Z'
        fill='#0CBA8C'
      />
    </g>
    <defs>
      <clipPath id='mcp-auth-complete'>
        <rect width='14' height='14' fill='white' />
      </clipPath>
    </defs>
  </svg>
);

function resolveFromOverrides(serverName: string, theme: 'light' | 'dark'): string {
  const direct = getPluginIcon({ name: serverName }, theme);
  if (direct) return direct;

  const parts = serverName.split('-');
  for (const part of parts) {
    if (!part) continue;
    const icon = getPluginIcon({ name: part }, theme);
    if (icon) return icon;
  }
  return '';
}

type CardStatus = 'idle' | 'awaiting' | 'authenticating' | 'authenticated' | 'skipped';

interface MCPUnauthorizedCardProps {
  serverName: string;
  onSkip?: () => void | Promise<void>;
}

export const MCPUnauthorizedCard: React.FC<MCPUnauthorizedCardProps> = observer(
  ({ serverName, onSkip }) => {
    useLingui();
    const { theme } = useTheme();
    const [skipped, setSkipped] = useState(false);
    const [authInitiated, setAuthInitiated] = useState(false);
    const [failedIconSrc, setFailedIconSrc] = useState<string | null>(null);

    const icon = resolveFromOverrides(serverName, theme);
    const hasPluginIcon = Boolean(icon && failedIconSrc !== icon);

    const authState = mcpCacheService.getMCPAuthState(serverName);
    const authStatus = authState?.status;
    const isAuthenticating = mcpCacheService.isAuthenticating(serverName);

    const resolvedStatus: CardStatus = skipped
      ? 'skipped'
      : authStatus === 'authenticated'
        ? 'authenticated'
        : authStatus === 'pending'
          ? 'authenticating'
          : authInitiated || isAuthenticating || authStatus === 'awaiting_callback'
            ? 'awaiting'
            : 'idle';

    const handleAuthenticate = useCallback(async () => {
      setAuthInitiated(true);
      await mcpCacheService.startAuth(serverName);
      // startAuth 内部 catch 所有错误，不会抛出；
      // 当 auth 结果为 failed/timed_out 时，MobX authState 变化会
      // 让 resolvedStatus 回落到 idle（因为不是 pending/authenticated）
      setAuthInitiated(false);
    }, [serverName]);

    const handleSkip = useCallback(() => {
      setSkipped(true);
      void onSkip?.();
    }, [onSkip]);

    /** 仅 idle / awaiting 可 Skip；鉴权中勿把整个主按钮设为 disabled，否则 design Button 的 disabled:opacity-45 会让 loading 几乎不可见 */
    const canSkip = resolvedStatus === 'idle' || resolvedStatus === 'awaiting';
    const isAuthAwaiting = resolvedStatus === 'awaiting';
    const isAuthBusy = resolvedStatus === 'authenticating';
    const isAuthDone = resolvedStatus === 'authenticated';
    const isPrimaryFrozen = isAuthBusy || isAuthDone;

    if (resolvedStatus === 'skipped') return null;

    return (
      <div className='w-full select-none rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-3'>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
          <div className='flex min-w-0 flex-[1_1_280px] flex-col gap-[2px]'>
            <div className='flex w-full items-center gap-1.5'>
              <div className='flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden'>
                {hasPluginIcon ? (
                  <img
                    src={icon}
                    alt={serverName}
                    className='h-full w-full object-contain'
                    onError={() => setFailedIconSrc(icon)}
                  />
                ) : (
                  <ConnectorsIcon
                    size={16}
                    aria-hidden
                    className='text-black-clear-65-v2'
                  />
                )}
              </div>
              <p className='min-w-0 flex-1 text-[14px] font-medium leading-5 text-black-clear-85-v2'>
                {`${t`Connect with`} ${serverName}`}
              </p>
            </div>
            <div className='flex w-full items-center pl-[22px]'>
              <p className='min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-45-v2'>
                {t`Enables the agent to use custom tools and third-party connectors.`}
              </p>
            </div>
          </div>

          <div className='ml-auto flex max-w-full flex-[0_1_auto] flex-wrap items-start justify-end gap-1.5'>
            <Button
              size={28}
              variant='outline'
              className='!font-normal [&_*]:!font-normal'
              isDisabled={!canSkip}
              onClick={handleSkip}
            >
              {t`Skip`}
            </Button>
            <Button
              size={28}
              variant='primary'
              // 等待浏览器授权时保留可点击态，允许用户再次触发跳转；
              // token 交换中和已完成态才冻结主按钮。
              className={
                [
                  '!font-normal [&_*]:!font-normal',
                  (isAuthAwaiting || isAuthBusy) &&
                    '!opacity-100 disabled:!opacity-100 inline-flex items-center gap-1',
                  isAuthDone &&
                    '!opacity-100 pointer-events-none cursor-default inline-flex items-center gap-1',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              aria-disabled={isPrimaryFrozen}
              tabIndex={isPrimaryFrozen ? -1 : undefined}
              onClick={() => {
                if (isPrimaryFrozen) return;
                void handleAuthenticate();
              }}
            >
              {(isAuthAwaiting || isAuthBusy) && (
                <Loader2
                  className='h-[15px] w-[15px] shrink-0 animate-spin text-white-clear-100-v2'
                  aria-hidden
                />
              )}
              {isAuthDone && <TerminalCompleteIcon className='shrink-0' />}
              {t`Authenticate`}
            </Button>
          </div>
        </div>
      </div>
    );
  },
);
