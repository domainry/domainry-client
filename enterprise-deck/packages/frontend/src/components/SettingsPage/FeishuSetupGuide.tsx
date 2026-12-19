import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ipcService } from '../../services/IPCService';
import { GuideCopyButton } from '../GuideCopyButton';
import { GuideOpenButton } from '../GuideOpenButton';

interface FeishuSetupGuideProps {
  appIdInput?: React.ReactNode;
  credentialInputs?: React.ReactNode;
  existingBotMode?: boolean;
  includePostConnectSteps?: boolean;
  isGeneratingQRCode?: boolean;
  onGenerateQRCode?: () => void;
  onRefreshQRCode?: () => void;
  registrationExpireIn?: number | null;
  registrationStatus?: 'polling' | 'slow_down' | 'domain_switched' | 'connected' | null;
  registrationUrl?: string | null;
  waitingForAppId?: boolean;
  webhookURL?: string;
  idPrefix?: string;
}

interface FeishuPostConnectStepsProps {
  startStep?: number;
  className?: string;
  includeWebhookStep?: boolean;
  webhookURL?: string;
}

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full bg-black-clear-35-v2 text-white-clear-100-v2 text-[10px] leading-[18px] text-center font-semibold mt-px';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] border-l border-dashed border-black-clear-15-v2';
const GUIDE_STEP_CONTENT_OFFSET_CLASS = 'pl-[34px]';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex gap-4 items-start'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <span className='text-[14px] leading-[150%] text-black-clear-85-v2'>{children}</span>
    </div>
  );
}

function CopyableURL({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className='relative mt-2 rounded-[4px] bg-black-clear-4-v2 p-2 pr-10'>
      <code className='break-all text-[13px] leading-[150%] font-mono text-black-clear-85-v2'>
        {url}
      </code>
      <GuideCopyButton copied={copied} className='absolute top-1 right-1' onPress={handleCopy} />
    </div>
  );
}

function FeishuQRCodePanel({
  onRefresh,
  url,
  idPrefix = '',
}: {
  onRefresh?: () => void;
  url: string;
  idPrefix?: string;
}) {
  const [qrCodeDataUrl, setQRCodeDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setQRCodeDataUrl(null);
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'L',
      margin: 3,
      width: 220,
    }).then(dataUrl => {
      if (mounted) {
        setQRCodeDataUrl(dataUrl);
      }
    }).catch(() => {
      if (mounted) {
        setQRCodeDataUrl(null);
      }
    });
    return () => {
      mounted = false;
    };
  }, [url]);

  return (
    <div className='flex flex-col items-center justify-center gap-5'>
      <div className='flex size-[240px] items-center justify-center rounded-[12px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-2.5'>
        {qrCodeDataUrl ? (
          <img src={qrCodeDataUrl} alt='Feishu app authorization QR code' className='size-[220px]' />
        ) : (
          <span className='text-[14px] leading-[150%] text-black-clear-45-v2'>
            Generating QR…
          </span>
        )}
      </div>
      <button
        type='button'
        className='flex h-6 min-w-12 items-center justify-center rounded-[17px] bg-black-clear-4-v2 px-3 py-[3px] text-[14px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-6-v2 disabled:opacity-50'
        onClick={onRefresh}
        disabled={!onRefresh}
       data-testid={`${idPrefix}button`}>
        {t`Refresh QR code`}
      </button>
    </div>
  );
}

const codeCls =
  'mx-1 inline box-decoration-clone rounded-[6px] bg-black-clear-6-v2 px-[6px] py-px font-mono text-[13px] font-semibold text-black-clear-85-v2';
const FEISHU_PERMISSION_JSON = {
  scopes: {
    tenant: [
      'im:message:send_as_bot',
      'im:message',
      'im:resource',
      'im:chat',
      'im:chat:readonly',
      'im:message.p2p_msg:readonly',
      'im:message.group_at_msg:readonly',
      'contact:contact.base:readonly',
      'contact:user.base:readonly',
      'contact:user.employee_id:readonly',
      'docs:document.content:read',
      'wiki:wiki:readonly',
      'application:application:self_manage',
    ],
    user: [],
  },
};

const permissionJson = JSON.stringify(FEISHU_PERMISSION_JSON, null, 2);

export function FeishuPostConnectSteps({
  startStep = 4,
  className,
  includeWebhookStep = true,
  webhookURL,
}: FeishuPostConnectStepsProps) {
  const eventStepNumber = includeWebhookStep ? startStep + 1 : startStep;
  return (
    <div className={className ?? 'flex flex-col gap-4 text-[14px] text-black-clear-85-v2'}>
      {includeWebhookStep ? (
        <div className='relative'>
          <span className={GUIDE_STEP_CONNECTOR_CLASS} />
          <SetupStep n={startStep}>
            After saving, copy the generated webhook URL into{' '}
            <b>事件和回调 (Events & Callbacks)</b>
          </SetupStep>
          {webhookURL ? (
            <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
              <CopyableURL url={webhookURL} />
            </div>
          ) : null}
        </div>
      ) : null}

      <SetupStep n={eventStepNumber}>
        On the same page, add events: <code className={codeCls}>im.message.receive_v1</code> and{' '}
        <code className={codeCls}>im.chat.disbanded_v1</code>, then <b>Create and publish version</b>
      </SetupStep>
    </div>
  );
}

export function FeishuSetupGuide({
  appIdInput,
  credentialInputs,
  existingBotMode = false,
  includePostConnectSteps = false,
  isGeneratingQRCode = false,
  onGenerateQRCode,
  onRefreshQRCode,
  registrationUrl,
  waitingForAppId = false,
  webhookURL,
  idPrefix = '',
}: FeishuSetupGuideProps) {
  useLingui();
  const [copied, setCopied] = useState(false);
  const scanMode = !credentialInputs;

  const handleOpenFeishu = () => {
    ipcService.file.openExternal(registrationUrl ?? 'https://open.feishu.cn/app');
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(permissionJson).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (scanMode) {
    return (
      <div className='flex w-full flex-col items-start gap-5 text-black-clear-85-v2'>
        <div className='flex w-full flex-col gap-1'>
          <div className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
            {t`Configure Feishu`}
          </div>
          <div className='text-[13px] leading-[150%] text-black-clear-45-v2'>
            {existingBotMode
              ? t`Enter an existing Feishu App ID, then scan the QR code to authorize it. This QR code expires in 60 minutes.`
              : t`Scan the QR code below with Feishu to automatically create and configure the bot. This QR code expires in 60 minutes.`}
          </div>
        </div>
        <div className='flex w-full flex-col items-center gap-2'>
          {appIdInput ? <div className='w-full max-w-[300px]'>{appIdInput}</div> : null}
          {registrationUrl ? (
            <FeishuQRCodePanel
              url={registrationUrl}
              onRefresh={onRefreshQRCode}
              idPrefix={idPrefix}
            />
          ) : (
            <div className='flex size-[240px] flex-col items-center justify-center gap-3 rounded-[12px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-2.5'>
              <span className='text-center text-[14px] leading-[150%] text-black-clear-45-v2'>
                {waitingForAppId
                  ? t`Enter App ID to generate QR.`
                  : t`Select a Manager, then generate the QR code.`}
              </span>
              {!waitingForAppId && onGenerateQRCode ? (
                <button
                  type='button'
                  className='flex h-6 min-w-12 items-center justify-center rounded-[17px] bg-black-clear-4-v2 px-3 py-[3px] text-[14px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-6-v2 disabled:opacity-50'
                  onClick={onGenerateQRCode}
                  disabled={isGeneratingQRCode}
                 data-testid={`${idPrefix}button-generate-qr`}>
                  {isGeneratingQRCode ? t`Generating QR…` : t`Generate QR code`}
                </button>
              ) : null}
            </div>
          )}
          <p className='mt-1 text-center text-[14px] leading-[150%] text-black-clear-85-v2'>
            {t`You can also configure it on desktop.`}{' '}
            <button
              type='button'
              className='text-status-info-info-v2 hover:underline'
              onClick={handleOpenFeishu}
             data-testid={`${idPrefix}button-go-to-setup`}>
              {t`Go to setup`}
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-4 text-[14px] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          Visit{' '}
          <button
            type='button'
            className='text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0 text-[14px] leading-[150%] font-medium'
            onClick={handleOpenFeishu}
           data-testid={`${idPrefix}button-open-feishu-cn`}>
            open.feishu.cn
          </button>
          , {existingBotMode ? <b>open your existing custom app</b> : <b>click Create Custom App</b>}
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton label='Open open.feishu.cn' onPress={handleOpenFeishu} />
        </div>
      </div>

      <div className='relative flex gap-4 items-start'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <span className={GUIDE_STEP_DOT_CLASS}>2</span>
        <div className='flex flex-col gap-2 flex-1 min-w-0'>
          <span className='text-[14px] leading-[150%] text-black-clear-85-v2'>
            Open <b>Permissions &amp; Scopes</b> and Batch import/export scopes with JSON:
          </span>
          <div className='relative self-stretch h-[107px] rounded-[4px] bg-black-clear-4-v2 p-2'>
            <div className='h-full overflow-auto'>
              <pre className='min-w-0 pr-10 text-[13px] leading-[150%] font-mono text-black-clear-85-v2 whitespace-pre-wrap'>
                {permissionJson}
              </pre>
            </div>
            <GuideCopyButton copied={copied} className='absolute top-1 right-1' onPress={handleCopy} />
          </div>
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        {includePostConnectSteps ? <span className={GUIDE_STEP_CONNECTOR_CLASS} /> : null}
        <SetupStep n={3}>
          In the app's <b>Credentials &amp; Basic Info</b>, copy the <b>App ID</b> (
          <code className={codeCls}>cli_xxx</code>) and <b>App Secret</b>, fill them below, then
          click <b>Connect</b>
        </SetupStep>
        <div className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-2`}>
          {credentialInputs}
        </div>
      </div>

      {includePostConnectSteps ? (
        <FeishuPostConnectSteps startStep={4} includeWebhookStep webhookURL={webhookURL} />
      ) : null}
    </div>
  );
}
