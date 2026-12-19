import { getChatTelemetryContext } from '@/components/Chatbox/logChatbox';
import { buildBaseTelemetryExt, type TelemetryContext } from '@/utils/telemetryUtils';

export const buildChatTelemetryAction = async (
  ctx: TelemetryContext,
  type: 'display' | 'click' | 'error',
  target: string,
  extParams?: Record<string, unknown>,
) => {
  const { from, page } = getChatTelemetryContext(ctx.session ?? undefined);

  return {
    from,
    page,
    type,
    target,
    ext: {
      ...(await buildBaseTelemetryExt(ctx)),
      ...extParams,
    },
  };
};
