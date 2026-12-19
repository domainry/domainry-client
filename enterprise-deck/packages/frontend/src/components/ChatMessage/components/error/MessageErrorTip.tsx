import type { StatusMessageCode } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';
import { ByokApiErrorCard } from './ByokApiErrorCard';
import { ChatErrorTip } from './ChatErrorTip';
interface MessageErrorTipProps {
  code: Omit<StatusMessageCode, 'success' | 'pending'>;
  detail: string | undefined;
  isLatestMessage: boolean;
  modelKey?: string;
  onRetry?: () => Promise<boolean>;
}
export const MessageErrorTip = observer(
  ({ code, detail, isLatestMessage }: MessageErrorTipProps) => {
    const { project, session, chatboxRef, telemetryPage } = useChatMessageContext();
    if (
      !code ||
      code === 'success' ||
      code === 'pending' ||
      code === 'PROMPT_CACHE_DIAGNOSTIC_ERROR'
    )
      return null;
    if (code === 'BYOK_UPSTREAM_PROVIDER_ERROR')
      return isLatestMessage ? <ByokApiErrorCard error={detail ?? String(code)} /> : null;
    return (
      <ChatErrorTip
        code={code}
        project={project}
        session={session}
        chatboxRef={chatboxRef}
        detail={detail}
        actionButtonVisible={isLatestMessage}
        telemetryPage={telemetryPage}
      />
    );
  },
);
