import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ipcService } from '../../services/IPCService';
import {
  DISCORD_INVITE_PERMISSION_LABELS,
  getDiscordInviteUrlFromToken,
} from '../../utils/discordInvite';
import { GuideOpenButton } from '../GuideOpenButton';

interface DiscordSetupGuideProps {
  tokenInput?: React.ReactNode;
  botTokenValue?: string;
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

export function DiscordSetupGuide({ tokenInput, botTokenValue = '' }: DiscordSetupGuideProps) {
  useLingui();
  const inviteUrl = getDiscordInviteUrlFromToken(botTokenValue);

  const handleOpenDeveloperPortal = () => {
    ipcService.file.openExternal('https://discord.com/developers/applications');
  };

  const handleOpenInviteUrl = () => {
    if (!inviteUrl) return;
    ipcService.file.openExternal(inviteUrl);
  };

  return (
    <div className='flex flex-col gap-4 text-[14px] text-black-clear-85-v2'>
      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={1}>
          {t`Visit`}{' '}
          <button
            type='button'
            className='text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0 text-[14px] leading-[150%] font-medium'
            onClick={handleOpenDeveloperPortal}
           data-testid='discord-setup-guide-button-discord-com-developers-applica'>
            discord.com/developers/applications
          </button>
          {t`, click `}
          <b>{t`New Application`}</b>
          {t`, then go to the `}
          <b>{t`Bot`}</b>
          {t` section and click `}
          <b>{t`Add Bot`}</b>
        </SetupStep>
        <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>
          <GuideOpenButton
            label={t`Open Discord Developer Portal`}
            onPress={handleOpenDeveloperPortal}
            color='#5865F2'
          />
        </div>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={2}>
          {t`In the `}
          <b>{t`Bot`}</b>
          {t` section, scroll down to `}
          <b>{t`Privileged Gateway Intents`}</b>
          {t` and enable `}
          <b>{t`Message Content Intent`}</b>
          {t`, then click `}
          <b>{t`Save Changes`}</b>
        </SetupStep>
      </div>

      <div className='relative flex flex-col gap-2'>
        <span className={GUIDE_STEP_CONNECTOR_CLASS} />
        <SetupStep n={3}>
          {t`Still in the `}
          <b>{t`Bot`}</b>
          {t` section, click `}
          <b>{t`Reset Token`}</b>
          {t` to generate a bot token — copy it, paste it below, then continue to the next step`}
        </SetupStep>
        {tokenInput ? <div className={GUIDE_STEP_CONTENT_OFFSET_CLASS}>{tokenInput}</div> : null}
      </div>

      <div className='relative flex flex-col gap-2'>
        <SetupStep n={4}>
          {t`Open the invite link, choose your server, and authorize the bot. The link already includes these permissions:`}{' '}
          <b>{DISCORD_INVITE_PERMISSION_LABELS.join(', ')}</b>
          {t`. After inviting it, mention the bot in the target server channel (for example, @bot hello) to get a server/channel pairing code. For DM pairing, send the bot any direct message.`}
        </SetupStep>
        <div className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-2`}>
          <GuideOpenButton
            label={t`Open Discord invite URL`}
            onPress={handleOpenInviteUrl}
            isDisabled={!inviteUrl}
            color='#5865F2'
          />
          {!inviteUrl ? (
            <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
              {t`Enter your bot token to generate the invite link.`}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
