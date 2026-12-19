import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Input } from '@verdent/design/v2';

import lineAutoResponseMessagesImg from '../../assets/guide-steps/line-auto-response-messages.jpg';
import lineChannelAccessTokenImg from '../../assets/guide-steps/line-channel-access-token.png';
import lineChannelSecretImg from '../../assets/guide-steps/line-channel-secret.png';
import { ipcService } from '../../services/IPCService';
import { GuideOpenButton } from '../GuideOpenButton';
import { LINE_BRAND_COLOR } from './LineColorIcon';
import { LineGuideScreenshot } from './LineGuideScreenshot';
import { LineStepByStepGuide } from './LineStepByStepGuide';

interface LineSetupGuideProps {
  channelAccessToken: string;
  channelSecret: string;
  disabled: boolean;
  onChannelAccessTokenChange: (value: string) => void;
  onChannelSecretChange: (value: string) => void;
}

const GUIDE_STEP_DOT_CLASS =
  'relative z-[1] mt-px h-[18px] w-[18px] shrink-0 rounded-full bg-black-clear-35-v2 text-[10px] leading-[18px] text-center font-semibold text-white-clear-100-v2';
const GUIDE_STEP_CONNECTOR_CLASS =
  'absolute bottom-[-12.5px] left-[9px] top-[23.5px] border-l border-dashed border-black-clear-15-v2';
const GUIDE_STEP_CONTENT_OFFSET_CLASS = 'pl-[34px]';

function SetupStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className='flex items-start gap-4'>
      <span className={GUIDE_STEP_DOT_CLASS}>{n}</span>
      <span className='text-[14px] leading-[150%] text-black-clear-85-v2'>{children}</span>
    </div>
  );
}

export function LineSetupGuide({
  channelAccessToken,
  channelSecret,
  disabled,
  onChannelAccessTokenChange,
  onChannelSecretChange,
}: LineSetupGuideProps) {
  useLingui();

  const handleOpenConsole = () => {
    ipcService.file.openExternal('https://developers.line.biz/console/');
  };

  const handleOpenOfficialAccountManager = () => {
    ipcService.file.openExternal('https://manager.line.biz/');
  };

  return (
    <div className='flex flex-col gap-4 text-[14px] leading-[150%] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          <Trans>
            Open LINE Developers Console and select your bot’s Messaging API channel.
          </Trans>
          <LineStepByStepGuide />
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton
            label={t`Open LINE Developers Console`}
            color={LINE_BRAND_COLOR}
            onPress={handleOpenConsole}
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          <Trans>
            Under <b>Basic settings</b>, copy the <b>Channel secret</b> and paste it below.
          </Trans>
          <LineGuideScreenshot
            src={lineChannelSecretImg}
            name={t`LINE Channel Secret`}
          />
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <Input
            size={32}
            type='password'
            placeholder={t`Channel Secret`}
            value={channelSecret}
            onValueChange={onChannelSecretChange}
            isDisabled={disabled}
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>
            Under <b>Messaging API</b>, create or copy the <b>Channel access token</b>, then paste it
            below.
          </Trans>
          <LineGuideScreenshot
            src={lineChannelAccessTokenImg}
            name={t`LINE Channel Access Token`}
          />
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <Input
            size={32}
            type='password'
            placeholder={t`Channel Access Token`}
            value={channelAccessToken}
            onValueChange={onChannelAccessTokenChange}
            isDisabled={disabled}
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={4}>
          <Trans>
            In <b>LINE Official Account Manager</b>, go to <b>Settings → Response settings</b> and turn
            off <b>Auto-response messages</b>.
          </Trans>
          <LineGuideScreenshot
            src={lineAutoResponseMessagesImg}
            name={t`LINE Auto-response messages`}
          />
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton
            label={t`Open LINE Official Account Manager`}
            color={LINE_BRAND_COLOR}
            onPress={handleOpenOfficialAccountManager}
          />
        </div>
      </div>

      <SetupStep n={5}>
        <Trans>
          Click <b>Connect</b>. Verdent will complete the setup and test the connection automatically.
        </Trans>
      </SetupStep>
    </div>
  );
}
