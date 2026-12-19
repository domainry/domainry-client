import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import type { GatewayManagerBotBinding, LineBotConnection } from '@verdent/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { ipcService } from '../services/IPCService';
import { GuideOpenButton } from './GuideOpenButton';
import { LINE_BRAND_COLOR } from './HomePage/LineColorIcon';

interface LinePairingQrCodeProps {
  binding?: GatewayManagerBotBinding;
  connection?: LineBotConnection | null;
}

export function LinePairingQrCode({ binding, connection }: LinePairingQrCodeProps) {
  useLingui();
  const matchingConnection =
    connection &&
    (!binding ||
      (connection.managerSessionId === binding.managerSessionId &&
        connection.destinationBotUserId === binding.accountId))
      ? connection
      : null;
  const savedBasicId = typeof binding?.config?.basicId === 'string' ? binding.config.basicId : '';
  const rawBasicId = matchingConnection?.basicId?.trim() || savedBasicId.trim();
  const basicId = rawBasicId ? (rawBasicId.startsWith('@') ? rawBasicId : `@${rawBasicId}`) : '';
  const url = basicId ? `https://line.me/R/ti/p/${encodeURIComponent(basicId)}` : '';
  const [qrCode, setQrCode] = useState<{ url: string; dataUrl: string | null } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    void QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
      // Keep the QR code readable independently of the app's theme.
      color: { dark: '#000000', light: '#ffffff' },
    }).then(
      dataUrl => {
        if (!cancelled) setQrCode({ url, dataUrl });
      },
      () => {
        if (!cancelled) setQrCode({ url, dataUrl: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!url) {
    return (
      <p className='text-[14px] leading-[150%] text-black-clear-85-v2'>
        <Trans>Reconnect your LINE bot from channel setup to load its QR code.</Trans>
      </p>
    );
  }

  const currentQrCode = qrCode?.url === url ? qrCode : null;
  return (
    <div className='flex w-full flex-col items-start gap-5 text-black-clear-85-v2'>
      <div className='flex w-full flex-col gap-1'>
        <p className='text-[16px] font-semibold leading-[150%]'>
          <Trans>Link your LINE account</Trans>
        </p>
        <div className='text-[13px] leading-[150%] text-black-clear-45-v2'>
          <p>
            <Trans>Scan the QR code below with LINE to add the bot as a friend.</Trans>
          </p>
          <p>
            <Trans>
              Send any message to the bot. It will reply with an 8-character verification code.
            </Trans>
          </p>
        </div>
      </div>

      <div className='flex w-full flex-col items-center gap-5 text-center'>
        <div className='flex flex-col gap-1'>
          <p className='text-[16px] font-semibold leading-[150%]'>
            {matchingConnection?.displayName || binding?.displayName || 'LINE'}
          </p>
          <p className='text-[14px] leading-[150%] text-black-clear-55-v2'>{basicId}</p>
        </div>
        <div className='flex size-[240px] items-center justify-center overflow-hidden rounded-[12px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-2.5'>
          {currentQrCode?.dataUrl ? (
            <img
              src={currentQrCode.dataUrl}
              alt={t`Scan with LINE to add this bot as a friend`}
              width={220}
              height={220}
            />
          ) : (
            <p role='status' className='px-3 text-[14px] leading-[150%] text-black-clear-55-v2'>
              {currentQrCode
                ? t`Could not generate the QR code. Use the link below instead.`
                : t`Generating QR…`}
            </p>
          )}
        </div>
        <GuideOpenButton
          label={t`Open in LINE`}
          color={LINE_BRAND_COLOR}
          onPress={() => ipcService.file.openExternal(url)}
        />
      </div>
    </div>
  );
}
