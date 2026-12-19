import { ChannelSetupPanel } from '@/components/HomePage/ChannelSetupPanel';
import {
  CHANNEL_SETUP_META,
  isConfigurableChannelType,
} from '@/components/HomePage/channelSetupMeta';
import { appController } from '@/models/AppController';
import { observer } from 'mobx-react-lite';
import { useCallback } from 'react';
import { MainTitleBar } from '../MainTitleBar';
import type { MainRouteView } from '../../types';

export const ChannelSetupView: MainRouteView<'channel-setup'> = observer(
  function ChannelSetupView({ route, model }) {
    const channelType = route.channelType;

    /**
     * 关闭 setup 视图（取消按钮 / setup 成功后由 ChannelSetupPanel 主动调用）：
     * 1. 清掉 `appController.managerSetupChannelType` 字段。
     *    - 否则 sidebar 兜底（ManagerSection.activeSetupChannelType）继续读到该字段，
     *      会留下"链接 X"幽灵项；同时下次再次触发同 channelType 的 setup 时，
     *      `WorkbenchModel.bindManagerSetupChannelTypeToRoute` reaction 因为
     *      observable 值未变而不会重新触发。
     * 2. 通过 `previousMainRoute` 回到打开 setup 之前的路由
     *    （通常是用户当时所在的 Verdie-dawang 等具体 IM 频道页），
     *    `selectedGatewayChannelId` 在切到 channel-setup 时不会被自动清，所以
     *    回到 manager-session 后会自然定位到原 channel。
     */
    const handleClose = useCallback(() => {
      appController.closeManagerChannelSetup();
      const prev = model.previousMainRoute;
      if (prev) {
        if (prev.kind === 'project-task') model.openProjectTaskRoute(prev);
        else model.openMain(prev.kind, prev);
      } else {
        model.openDefaultManagerRoute();
      }
    }, [model]);

    if (!isConfigurableChannelType(channelType)) {
      return null;
    }

    const meta = CHANNEL_SETUP_META[channelType];
    const Icon = meta.icon;

    return (
      <div className='flex h-full w-full flex-col'>
        <MainTitleBar
          model={model}
          className='flex items-center gap-[6px] px-3'
        >
          <div className='flex size-4 shrink-0 items-center justify-center overflow-hidden'>
            <Icon className='size-4' />
          </div>
          <p className='shrink-0 whitespace-nowrap text-[13px] font-semibold leading-5 text-black-clear-85-v2'>
            Link {meta.label}
          </p>
        </MainTitleBar>
        <ChannelSetupPanel
          channelType={channelType}
          managerSessionId={route.managerSessionId}
          onClose={handleClose}
          className='flex flex-1 min-h-0 w-full flex-col'
        />
      </div>
    );
  },
);
