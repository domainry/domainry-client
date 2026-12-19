import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';
import { ipcService } from '../../services/IPCService';
import { GuideCopyButton } from '../GuideCopyButton';
import { GuideOpenButton } from '../GuideOpenButton';

interface WhatsAppSetupGuideProps {
  webhookURL: string;
  verifyToken?: string;
  verifyTokenLoading?: boolean;
  verifyTokenError?: string;
  onRetryPrepareVerifyToken?: () => void;
  credentialInputs?: React.ReactNode;
  idPrefix?: string;
}

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full border border-black-clear-6-v2 bg-black-clear-55-v2 text-white-clear-85-v2 text-[10px] flex items-center justify-center font-semibold mt-px';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] w-px bg-black-clear-15-v2';
const GUIDE_STEP_CONTENT_OFFSET_CLASS = 'pl-[26px]';
const BRAND_META = 'Meta';
const BRAND_WHATSAPP = 'WhatsApp';
const TERM_WEBHOOK = 'Webhook';
const TERM_CALLBACK_URL = 'Callback URL';
const TERM_WHATSAPP_BUSINESS_ACCOUNT = `${BRAND_WHATSAPP} Business Account`;
const TERM_PHONE_NUMBER_ID = 'Phone number ID';
const TERM_WABA_ID = 'WABA ID';
const TERM_SYSTEM_USER = 'System User';
const TERM_META_APP = `${BRAND_META} App`;
const TERM_CLOUD_API = 'Cloud API';
const TERM_PIN = 'PIN';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex gap-2 items-start'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>{children}</span>
    </div>
  );
}

function CopyableValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className='relative mt-2 rounded-[4px] bg-black-clear-4-v2 p-2 pr-10'>
      <code className='break-all text-[11px] leading-[18px] font-mono text-black-clear-85-v2'>
        {value}
      </code>
      <GuideCopyButton copied={copied} className='absolute top-1 right-1' onPress={handleCopy} />
    </div>
  );
}

function CopyableSetting({ label, value }: { label: string; value: string }) {
  return (
    <div className='flex flex-col gap-1'>
      <span className='text-[11px] font-medium leading-4 text-black-clear-45-v2'>{label}</span>
      <CopyableValue value={value} />
    </div>
  );
}

const codeCls =
  'mx-1 px-1 rounded bg-black-clear-6-v2 text-[12px] leading-[18px] font-semibold text-black-clear-85-v2 font-mono';

export function WhatsAppSetupGuide({
  webhookURL,
  verifyToken,
  verifyTokenLoading,
  verifyTokenError,
  onRetryPrepareVerifyToken,
  credentialInputs,
  idPrefix = '',
}: WhatsAppSetupGuideProps) {
  useLingui();

  const handleOpenMetaApps = () => {
    ipcService.file.openExternal('https://developers.facebook.com/apps/');
  };

  const handleOpenWhatsAppAccounts = () => {
    ipcService.file.openExternal('https://business.facebook.com/latest/settings/whatsapp_account');
  };

  return (
    <div className='flex flex-col gap-4 text-[12px] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          <Trans>
            In the {BRAND_META} app's <b>{TERM_WEBHOOK}</b> settings, choose{' '}
            <b>{TERM_WHATSAPP_BUSINESS_ACCOUNT}</b> as the product, then set this callback URL,
            enter the verify token below, and subscribe to{' '}
            <code className={codeCls}>messages</code>.
          </Trans>
        </SetupStep>
        {webhookURL ? (
          <div className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-2`}>
            <GuideOpenButton label={t`Open ${BRAND_META} Developers`} onPress={handleOpenMetaApps} />
            <CopyableSetting label={TERM_CALLBACK_URL} value={webhookURL} />
            <div className='flex flex-col gap-1'>
              <span className='text-[11px] font-medium leading-4 text-black-clear-45-v2'>
                <Trans>Webhook Verify Token</Trans>
              </span>
              {verifyToken ? <CopyableValue value={verifyToken} /> : null}
            </div>
            {verifyTokenLoading ? (
              <div className='rounded-[4px] bg-black-clear-4-v2 p-2 text-[11px] leading-[18px] text-black-clear-45-v2'>
                <Trans>Preparing verify token…</Trans>
              </div>
            ) : verifyTokenError ? (
              <div className='flex items-center justify-between gap-2 rounded-[4px] bg-danger/5 p-2 text-[11px] leading-[18px] text-danger'>
                <span>{verifyTokenError}</span>
                {onRetryPrepareVerifyToken ? (
                  <button
                    type='button'
                    className='shrink-0 rounded-[4px] px-1.5 py-[1px] text-[11px] font-medium leading-4 text-status-info-info-v2 transition-colors hover:bg-black-clear-6-v2'
                    onClick={onRetryPrepareVerifyToken}
                   data-testid={`${idPrefix}whats-app-setup-guide-button-retry`}>
                    <Trans>Retry</Trans>
                  </button>
                ) : null}
              </div>
            ) : !verifyToken ? (
              <div className='rounded-[4px] bg-black-clear-4-v2 p-2 text-[11px] leading-[18px] text-black-clear-45-v2'>
                <Trans>Verify token is not ready yet.</Trans>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          <Trans>
            Open {BRAND_WHATSAPP} Accounts, select the {TERM_WHATSAPP_BUSINESS_ACCOUNT} and business
            number, then copy the <b>{TERM_PHONE_NUMBER_ID}</b> and <b>{TERM_WABA_ID}</b>.
          </Trans>
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton
            label={t`Open ${BRAND_WHATSAPP} Accounts`}
            onPress={handleOpenWhatsAppAccounts}
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>
            Paste the {TERM_PHONE_NUMBER_ID}, {TERM_WABA_ID}, permanent {TERM_SYSTEM_USER} access
            token, and {TERM_META_APP} secret below.
          </Trans>
        </SetupStep>
        {credentialInputs ? (
          <div className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-2`}>
            {credentialInputs}
          </div>
        ) : null}
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={4}>
          <Trans>
            Click <b>Connect</b>. Verdent validates the number, registers it to {TERM_CLOUD_API}{' '}
            when the {TERM_PIN} is needed, and subscribes the {TERM_WABA_ID} to your {BRAND_META}{' '}
            app.
          </Trans>
        </SetupStep>
      </div>
    </div>
  );
}
