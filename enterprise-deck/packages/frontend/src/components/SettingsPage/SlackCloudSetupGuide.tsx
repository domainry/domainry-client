import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { useMemo, useState } from 'react';

import { ipcService } from '../../services/IPCService';
import { GuideCopyButton } from '../GuideCopyButton';
import { GuideOpenButton } from '../GuideOpenButton';

interface SlackCloudSetupGuideProps {
  /** 后端 GET /slack/app-builder/manifest-template 返回的 manifest JSON 字符串。 */
  manifestJson: string;
  /** 4 个凭据输入框（App ID / Client ID / Client Secret / Signing Secret），由外层 Modal 注入。 */
  credentialInputs?: React.ReactNode;
  /** manifest 加载中时禁用按钮、显示占位。 */
  manifestLoading?: boolean;
}

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full border border-black-clear-6-v2 bg-black-clear-55-v2 text-white-clear-85-v2 text-[10px] flex items-center justify-center font-semibold mt-px';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] w-px bg-black-clear-15-v2';
const GUIDE_STEP_CONTENT_OFFSET_CLASS = 'pl-[26px]';
const BRAND_SLACK = 'Slack';
const SLACK_APPS_HOST = 'api.slack.com/apps';
const TERM_JSON = 'JSON';
const TERM_OAUTH = 'OAuth';
const TERM_EVENT_REQUEST_URLS = 'Event Request URLs';
const TERM_BASIC_INFORMATION = 'Basic Information';
const TERM_APP_CREDENTIALS = 'App Credentials';
const TERM_APP_ID = 'App ID';
const TERM_CLIENT_ID = 'Client ID';
const TERM_CLIENT_SECRET = 'Client Secret';
const TERM_SIGNING_SECRET = 'Signing Secret';

const codeCls =
  'mx-1 px-1 rounded bg-black-clear-6-v2 text-[12px] leading-[18px] font-semibold text-black-clear-85-v2 font-mono';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex gap-2 items-start'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>{children}</span>
    </div>
  );
}

export function SlackCloudSetupGuide({
  manifestJson,
  credentialInputs,
  manifestLoading = false,
}: SlackCloudSetupGuideProps) {
  useLingui();
  const [copied, setCopied] = useState(false);
  const formattedManifestJson = useMemo(() => {
    if (!manifestJson) return '';
    try {
      return JSON.stringify(JSON.parse(manifestJson), null, 2);
    } catch {
      return manifestJson;
    }
  }, [manifestJson]);

  const handleOpenSlack = () => {
    ipcService.file.openExternal('https://api.slack.com/apps');
  };

  const handleCopy = () => {
    if (!formattedManifestJson) return;
    navigator.clipboard.writeText(formattedManifestJson).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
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
            onClick={handleOpenSlack}
           data-testid='slack-cloud-setup-guide-button'>
            {SLACK_APPS_HOST}
          </button>
          <Trans>
            , click <b>Create New App</b> → <b>From an app manifest</b>, pick the workspace you want
            to manage this app (does not need to be the install target).
          </Trans>
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton label={t`Open ${SLACK_APPS_HOST}`} onPress={handleOpenSlack} />
        </div>
      </div>

      <div className='relative flex gap-2 items-start'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <span className={GUIDE_STEP_DOT_CLASS}>2</span>
        <div className='flex flex-col gap-2 flex-1 min-w-0'>
          <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>
            <Trans>
              Switch to the <b>{TERM_JSON}</b> tab, paste the manifest below, then click{' '}
              <b>Next</b> and <b>Create</b>. The {TERM_OAUTH} callback &amp;{' '}
              {TERM_EVENT_REQUEST_URLS} are already filled in for you.
            </Trans>
          </span>
          <div className='relative self-stretch max-h-[200px] rounded-[4px] bg-black-clear-4-v2 p-2'>
            <div className='h-full max-h-[180px] overflow-auto'>
              <pre className='min-w-0 pr-10 text-[11px] leading-[18px] font-mono text-black-clear-85-v2 whitespace-pre-wrap'>
                {manifestLoading ? t`Loading manifest…` : formattedManifestJson || t`(unavailable)`}
              </pre>
            </div>
            <GuideCopyButton
              copied={copied}
              className='absolute top-1 right-1'
              onPress={handleCopy}
            />
          </div>
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>
            Open <b>{TERM_BASIC_INFORMATION}</b> → <b>{TERM_APP_CREDENTIALS}</b>, copy{' '}
            <b>{TERM_APP_ID}</b> (<code className={codeCls}>A0...</code>), <b>{TERM_CLIENT_ID}</b>,{' '}
            <b>{TERM_CLIENT_SECRET}</b> and <b>{TERM_SIGNING_SECRET}</b>, then paste them below.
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
          Click <b>Connect</b>. We will open a new window to authorize the app into your{' '}
          {BRAND_SLACK} workspace; finish the install there and this dialog will close
          automatically.
        </Trans>
      </SetupStep>
    </div>
  );
}
