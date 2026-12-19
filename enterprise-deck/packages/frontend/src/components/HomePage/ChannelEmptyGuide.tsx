import { GatewayPairingBotLink } from '@/components/GatewayPairingBotLink';
import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import type {
  ChannelType,
  GatewayPairingBotLink as GatewayPairingBotLinkType,
} from '@verdent/shared';

import { CHANNEL_SETUP_META, isConfigurableChannelType } from './channelSetupMeta';

interface ChannelEmptyGuideProps {
  channelType: string;
  needsPairing: boolean;
  pairingBotLink?: GatewayPairingBotLinkType;
  onSetup?: () => void;
}

function ChannelIcon({ channelType }: { channelType: string }) {
  if (isConfigurableChannelType(channelType)) {
    const Icon = CHANNEL_SETUP_META[channelType].icon;
    return <Icon className='w-6 h-6 flex-none' />;
  }
  return (
    <span className='w-6 h-6 flex-none rounded-full bg-black-clear-15-v2 text-[12px] leading-6 text-center text-black-clear-55-v2'>
      {channelType[0]?.toUpperCase()}
    </span>
  );
}

export function ChannelEmptyGuide({
  channelType,
  needsPairing,
  pairingBotLink,
  onSetup,
}: ChannelEmptyGuideProps) {
  useLingui();

  return (
    <div className='flex flex-col gap-2'>
      <div className='flex justify-start'>
        <ChannelIcon channelType={channelType} />
      </div>
      <div className='max-w-[680px] text-[13px] leading-[20px] text-black-clear-85-v2'>
        {needsPairing ? (
          <div className='flex flex-col gap-3'>
            <p>
              <Trans>
                This channel is connected but not yet paired to you.
                <br />
                <br />
                Send any message to the bot — it will reply with a pairing code. Then come back here
                to complete setup.
              </Trans>
            </p>
            {pairingBotLink ? (
              <GatewayPairingBotLink
                channelType={channelType as ChannelType}
                pairingBotLink={pairingBotLink}
              />
            ) : null}
            {onSetup && (
              <button
                type='button'
                className='self-start text-[12px] leading-[18px] text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0'
                onClick={onSetup}
              >
                <Trans>Enter pairing code</Trans>
              </button>
            )}
          </div>
        ) : (
          <div className='flex flex-col gap-3'>
            <p>
              <Trans>
                No conversations yet.
                <br />
                <br />
                Send a message to the bot to start a conversation — it will appear here
                automatically.
              </Trans>
            </p>
            {pairingBotLink ? (
              <GatewayPairingBotLink
                channelType={channelType as ChannelType}
                pairingBotLink={pairingBotLink}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
