import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Input } from '@verdent/design/v2';
import { useMemo, useState } from 'react';

import { getSlackManifestJson, normalizeSlackBotName } from '../../data/slackAppManifest';
import { personalizationStore } from '../../models/PersonalizationStore';
import { GuideCopyButton } from '../GuideCopyButton';
import { ipcService } from '../../services/IPCService';

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full border border-black-clear-6-v2 bg-black-clear-55-v2 text-white-clear-85-v2 text-[10px] flex items-center justify-center font-semibold mt-px';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] w-px bg-black-clear-55-v2';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex gap-2 items-start'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <div className='leading-relaxed min-w-0 flex-1'>{children}</div>
    </div>
  );
}

const codeCls = 'text-[11px] bg-clear-200 px-1 py-0.5 rounded font-mono';

export function SlackSetupGuide() {
  useLingui();
  const [copied, setCopied] = useState(false);
  const [appName, setAppName] = useState(() =>
    normalizeSlackBotName(personalizationStore.roleName),
  );
  const manifestJson = useMemo(() => getSlackManifestJson(appName), [appName]);

  const handleCopy = () => {
    navigator.clipboard.writeText(manifestJson).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleOpenSlack = () => {
    ipcService.file.openExternal('https://api.slack.com/apps');
  };

  return (
    <div className='flex flex-col gap-4 text-xs text-clear-600'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          <>
            {t`Visit`}{' '}
            <button
              type='button'
              className='text-blue-500 hover:underline cursor-pointer bg-transparent border-none p-0 text-xs font-medium'
              onClick={handleOpenSlack}
             data-testid='slack-setup-guide-button-api-slack-com-apps'>
              api.slack.com/apps
            </button>
            {t`, click `}
            <b>
              <Trans>Create New App</Trans>
            </b>
            {' → '}
            <b>
              <Trans>From an app manifest</Trans>
            </b>
          </>
        </SetupStep>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          <div className='flex flex-col gap-2'>
            <Input
              label={t`机器人名称`}
              placeholder={personalizationStore.roleName}
              value={appName}
              onValueChange={setAppName}
            />
            <div>
              <Trans>Select your workspace, switch to</Trans> <b>JSON</b>{' '}
              <Trans>tab, paste the manifest below, then click</Trans>{' '}
              <b>
                <Trans>Next</Trans>
              </b>{' '}
              <Trans>and</Trans>{' '}
              <b>
                <Trans>Create</Trans>
              </b>
            </div>
          </div>
        </SetupStep>

        <div className='relative'>
          <pre className='text-[11px] text-clear-500 bg-clear-100 rounded-md p-3 pr-16 max-h-[160px] overflow-auto leading-relaxed font-mono'>
            {manifestJson}
          </pre>
          <GuideCopyButton
            copied={copied}
            className='absolute top-1.5 right-1.5'
            onPress={handleCopy}
          />
        </div>
      </div>

      <div className='relative'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>Go to</Trans>{' '}
          <b>
            <Trans>Basic Information</Trans>
          </b>{' '}
          {' → '}
          <Trans>scroll to</Trans>{' '}
          <b>
            <Trans>App-Level Tokens</Trans>
          </b>{' '}
          {' → '}
          <Trans>click</Trans>{' '}
          <b>
            <Trans>Generate Token and Scopes</Trans>
          </b>
          <Trans>, name it (e.g.</Trans> <code className={codeCls}>manager</code>
          <Trans>), add scope</Trans> <code className={codeCls}>connections:write</code>
          <Trans>, click</Trans>{' '}
          <b>
            <Trans>Generate</Trans>
          </b>
          <Trans>, copy the token</Trans> (<code className={codeCls}>xapp-...</code>)
        </SetupStep>
      </div>

      <div className='relative'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={4}>
          <Trans>In the sidebar, go to</Trans>{' '}
          <b>
            <Trans>Install App</Trans>
          </b>{' '}
          {' → '}
          <b>
            <Trans>Install to Workspace</Trans>
          </b>{' '}
          {' → '} <Trans>Authorize, then copy the</Trans>{' '}
          <b>
            <Trans>Bot User OAuth Token</Trans>
          </b>{' '}
          (<code className={codeCls}>xoxb-...</code>)
        </SetupStep>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={5}>
          <Trans>Fill in both tokens below and click Next Step</Trans>
        </SetupStep>
      </div>

      <SetupStep n={6}>
        <Trans>After connecting, search for</Trans>{' '}
        <b>
          <code className={codeCls}>{appName.trim() || personalizationStore.roleName}</code>
        </b>{' '}
        <Trans>in Slack, open the app, and send any message. The bot will reply with a</Trans>{' '}
        <b>
          <Trans>pairing code</Trans>
        </b>
        <Trans>. Enter it in the next step to complete the setup</Trans>
      </SetupStep>
    </div>
  );
}
