import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';
import { ipcService } from '../../services/IPCService';
import { GuideCopyButton } from '../GuideCopyButton';
import { GuideOpenButton } from '../GuideOpenButton';

interface DingTalkSetupGuideProps {
  credentialInputs?: React.ReactNode;
  webhookURL?: string;
  idPrefix?: string;
}

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full border border-black-clear-6-v2 bg-black-clear-55-v2 text-white-clear-85-v2 text-[10px] flex items-center justify-center font-semibold mt-px';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] w-px bg-black-clear-15-v2';
const GUIDE_STEP_CONTENT_OFFSET_CLASS = 'pl-[26px]';
const BRAND_DINGTALK = 'DingTalk';
const TERM_HTTP_MODE = 'HTTP mode';
const TERM_CLIENT_ID_APPKEY = 'Client ID (AppKey)';
const TERM_CLIENT_SECRET_APPSECRET = 'Client Secret (AppSecret)';
const TERM_ROBOT_PERMISSION = 'qyapi_robot_sendmsg';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex gap-2 items-start'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>{children}</span>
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
      <code className='break-all text-[11px] leading-[18px] font-mono text-black-clear-85-v2'>
        {url}
      </code>
      <GuideCopyButton copied={copied} className='absolute top-1 right-1' onPress={handleCopy} />
    </div>
  );
}

const codeCls =
  'mx-1 px-1 rounded bg-black-clear-6-v2 text-[12px] leading-[18px] font-semibold text-black-clear-85-v2 font-mono';
const DINGTALK_APPS_URL = 'https://open-dev.dingtalk.com/fe/app';

export function DingTalkSetupGuide({ credentialInputs, webhookURL, idPrefix = '' }: DingTalkSetupGuideProps) {
  useLingui();

  const handleOpenDingTalk = () => {
    ipcService.file.openExternal(DINGTALK_APPS_URL);
  };

  return (
    <div className='flex flex-col gap-4 text-[12px] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          <Trans>Visit</Trans>{' '}
          <button
            type='button'
            className='text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0 text-[12px] leading-[18px] font-medium'
            onClick={handleOpenDingTalk}
           data-testid={`${idPrefix}button-open-dev-dingtalk-com`}>
            open-dev.dingtalk.com/fe/app
          </button>
          <Trans>, create or open an internal application with a robot.</Trans>
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton label={t`Open ${BRAND_DINGTALK} Apps`} onPress={handleOpenDingTalk} />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          <Trans>
            Set robot message receiving to <b>{TERM_HTTP_MODE}</b>, then paste this callback URL.
          </Trans>
        </SetupStep>
        {webhookURL ? (
          <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
            <CopyableURL url={webhookURL} />
          </div>
        ) : null}
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>
            Copy <b>{TERM_CLIENT_ID_APPKEY}</b> and <b>{TERM_CLIENT_SECRET_APPSECRET}</b>, then
            click <b>Connect</b>.
          </Trans>
        </SetupStep>
        {credentialInputs ? (
          <div className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-2`}>
            {credentialInputs}
          </div>
        ) : null}
      </div>

      <SetupStep n={4}>
        <Trans>
          Make sure the app has robot message permissions such as{' '}
          <code className={codeCls}>{TERM_ROBOT_PERMISSION}</code>, then publish the app version.
        </Trans>
      </SetupStep>
    </div>
  );
}
