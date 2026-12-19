import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { CHANNEL_SETUP_META, isConfigurableChannelType } from '@/components/HomePage/channelSetupMeta';
import { PendingChannelPairingView } from '@/components/HomePage/PendingChannelPairingView';
import { appController } from '@/models/AppController';

import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

export const PendingPairingView: MainRouteView<'pending-pairing'> = observer(
  function PendingPairingView({ route, model }) {
    const { gateway, managerSession } = appController;
    const channel = gateway.pendingPairingChannels.find(ch => ch.id === route.pendingId);

    // pending 卡片被清掉后，回到 manager session；若频道已经出现在聚合列表中则选中它。
    useEffect(() => {
      if (channel) return;

      const matched =
        managerSession.findGatewayChannelByPairingId(route.channelType, route.targetId) ??
        managerSession.findGatewayChannelByPairingId(route.channelType, route.senderId);

      model.openDefaultManagerRoute();
      if (matched) {
        managerSession.selectGatewayChannel(matched.channelId);
        return;
      }

      managerSession.selectGatewayChannel(null);
    }, [channel, model, route.channelType, route.senderId, route.targetId]);

    if (!channel) {
      // pending 已经消失但 effect 还没把路由切走（同一帧），先渲染空避免闪一下旧表单。
      return null;
    }

    const meta = isConfigurableChannelType(channel.channelType)
      ? CHANNEL_SETUP_META[channel.channelType]
      : null;
    const Icon = meta?.icon ?? null;

    return (
      <div className='flex h-full w-full flex-col'>
        <MainTitleBar model={model} className='flex items-center gap-[6px] px-3'>
          {Icon && (
            <div className='flex size-4 shrink-0 items-center justify-center overflow-hidden'>
              <Icon className='size-4' />
            </div>
          )}
          <p className='shrink-0 whitespace-nowrap text-[13px] font-semibold leading-5 text-black-clear-85-v2'>
            {meta ? `Pending ${meta.label}` : 'Pending Pairing'}
          </p>
        </MainTitleBar>
        <PendingChannelPairingView
          channel={channel}
          className='flex flex-1 min-h-0 w-full flex-col'
        />
      </div>
    );
  },
);
