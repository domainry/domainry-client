import { CHANNEL_SETUP_META, isConfigurableChannelType } from './channelSetupMeta';

export function ChannelTypeIcon({
  channelType,
  className = 'w-7 h-7 flex-none',
}: {
  channelType: string;
  className?: string;
}) {
  if (isConfigurableChannelType(channelType)) {
    const Icon = CHANNEL_SETUP_META[channelType].icon;
    return <Icon className={className} />;
  }

  return (
    <span
      className={`${className} rounded-full bg-black-clear-15-v2 text-center text-[10px] leading-[14px] text-black-clear-55-v2`}
    >
      {channelType[0]?.toUpperCase()}
    </span>
  );
}
