import { Trans } from '@lingui/react/macro';
import { ipcService } from '../../services/IPCService';
import { GuideOpenButton } from '../GuideOpenButton';

interface TelegramSetupGuideProps {
  tokenInput?: React.ReactNode;
  idPrefix?: string;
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

const codeCls =
  'mx-1 inline box-decoration-clone rounded-[6px] bg-black-clear-6-v2 px-[6px] py-px font-mono text-[13px] font-semibold text-black-clear-85-v2';

export function TelegramSetupGuide({ tokenInput, idPrefix = '' }: TelegramSetupGuideProps) {
  const handleOpenBotFather = () => {
    ipcService.file.openExternal('https://t.me/BotFather');
  };

  return (
    <div className='flex flex-col gap-4 text-[14px] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          <Trans>Open</Trans>{' '}
          <button
            type='button'
            className='text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0 text-[14px] leading-[150%] font-medium'
            onClick={handleOpenBotFather}
           data-testid={`${idPrefix}telegram-setup-guide-button-t-me-botfather`}>
            t.me/BotFather
          </button>
          {' '}
          <Trans>in Telegram, send</Trans>{' '}
          <code className={codeCls}>/newbot</code>
          {' '}
          <Trans>and follow the prompts to create a new bot</Trans>
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton
            label={<Trans>Open t.me/BotFather</Trans>}
            onPress={handleOpenBotFather}
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          <Trans>BotFather will reply with a</Trans>{' '}
          <b>
            <Trans>bot token</Trans>
          </b>{' '}
          <Trans>like</Trans>{' '}
          <code className={codeCls}>123456:ABC-DEF1234...</code>
          <Trans>. Copy it, paste the bot token below, and click</Trans>{' '}
          <b>
            <Trans>Connect</Trans>
          </b>
        </SetupStep>
        {tokenInput ? <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>{tokenInput}</div> : null}
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          <Trans>
            After connecting, Verdent will automatically register the webhook for your bot.
          </Trans>
        </SetupStep>
      </div>

      <SetupStep n={4}>
        <Trans>
          For group chats, turn off BotFather Privacy Mode first, or Verdent may not receive group
          messages when you mention the bot.
        </Trans>{' '}
        <Trans>In BotFather, send</Trans> <code className={codeCls}>/setprivacy</code>
        <Trans>, choose your bot, then select</Trans> <b>Disable</b>.{' '}
        <Trans>
          Then add the bot to a chat or mention it. Verdent will receive messages through the
          webhook.
        </Trans>
      </SetupStep>
    </div>
  );
}
