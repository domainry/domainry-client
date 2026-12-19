import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { EarthIcon, HintiLineIcon, WarnLineIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { StatusMessageCode, UserMessageBody } from '@verdent/shared';
import { ReactNode, useMemo, useState } from 'react';
import { appController } from '../../../../models/AppController';
import { ProjectModel } from '../../../../models/ProjectModel';
import { SessionModel } from '../../../../models/SessionModel';
import { ipcService } from '../../../../services/IPCService';
import { buildWebsiteOutboundUrl } from '../../../../services/orchestratorApiConfig';
import { ChatboxController } from '../../../Chatbox';
import type { TelemetryPage } from '../../context/ChatMessageContext';
import { SolidToolWrapper } from '../MessageList/common/SolidToolWrapper';
import { EnterpriseCreditRequestModal } from './EnterpriseCreditRequestModal';
import { enterpriseCreditMessages } from './enterpriseCreditMessages';

const REGIONS_URL = buildWebsiteOutboundUrl('https://verdent.ai/regions');
const WEBSITE_URL = buildWebsiteOutboundUrl('https://www.verdent.ai/');

function isByokErrorCode(code: ChatErrorTipProps['code'], detail?: string) {
  if (code !== 'LLM_API_UNAUTHORIZED' || !detail) return false;

  const normalizedDetail = detail.toLowerCase();
  return (
    normalizedDetail.includes('byok') ||
    normalizedDetail.includes('api key') ||
    normalizedDetail.includes('openrouter') ||
    normalizedDetail.includes('anthropic') ||
    normalizedDetail.includes('provider')
  );
}

function isClaudeAgentSdkConfigError(detail?: string) {
  if (!detail) return false;

  const normalizedDetail = detail.toLowerCase();
  return normalizedDetail.includes('claude agent sdk') && normalizedDetail.includes('api key');
}

export interface ChatErrorTipProps {
  code: Omit<StatusMessageCode, 'success' | 'pending'>;
  actionButtonVisible: boolean;
  project: ProjectModel;
  session?: SessionModel;
  chatboxRef: React.RefObject<ChatboxController | null>;
  detail?: string;
  telemetryPage?: TelemetryPage;
}

export function ChatErrorTip({
  code,
  project,
  session,
  actionButtonVisible,
  chatboxRef,
  detail,
  telemetryPage = 'chat',
}: ChatErrorTipProps) {
  const { i18n } = useLingui();
  const [creditRequestOpen, setCreditRequestOpen] = useState(false);

  const tipData = useMemo((): {
    label: ReactNode;
    actions?: { text: string; onClick: () => void; variant?: 'secondary' | 'outline' }[];
  } => {
    const retry = () => {
      if (!session) return;
      void chatboxRef.current?.getChatData().then(chatData => {
        if (!chatData) return;
        const userMessage: UserMessageBody = {
          ...chatData.message,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Retry' }] }],
        };
        const autoRoutingExecution = session.lastTurn?.metadata?.autoRoutingExecution;
        session.sendMessage(
          userMessage,
          [],
          { source: 'retry', page: telemetryPage },
          autoRoutingExecution ? { autoRoutingExecution } : undefined,
        );
      });
    };
    if (code === 'NETWORK_CONNECTION_ERROR') {
      return {
        label: t`Your network connection seems unstable. Please check your network and try again.`,
        actions: [{ text: t`Retry`, onClick: retry, variant: 'outline' }],
      };
    }
    if (code === 'UNEXPECTED_STOP_REASON_WITH_RETRY') {
      return {
        label: detail || t`An error occurred. (1000)`,
        actions: [{ text: t`Retry`, onClick: retry, variant: 'outline' }],
      };
    }
    if (
      code === 'UNEXPECTED_STOP_REASON' ||
      code === 'INVALID_ARGUMENT' ||
      code === 'LLM_CONF_ERR'
    ) {
      return {
        label: detail || t`An error occurred. (1001)`,
      };
    }
    if (code === 'OPERATION_TIMEOUT' || code === 'LLM_API_TIMEOUT') {
      return {
        label: t`Request timed out. Please try again.`,
        actions: [{ text: t`Retry`, onClick: retry, variant: 'outline' }],
      };
    }
    if (code === 'LLM_RATE_LIMIT_EXCEEDED') {
      return {
        label: t`The service is currently under heavy load. Please try again later.`,
        actions: [{ text: t`Retry`, onClick: retry, variant: 'outline' }],
      };
    }
    if (code === 'GEO_RESTRICTION_ERROR') {
      return {
        label: (
          <Trans>
            This model is not available. The model provider does not serve your region. Visit{' '}
            <a
              href={REGIONS_URL}
              target='_blank'
              rel='noopener noreferrer'
              className='inline-flex items-center gap-0.5 text-blue-600 underline'
            >
              <EarthIcon size={14} aria-hidden='true' className='shrink-0' />
              https://verdent.ai/regions
            </a>{' '}
            for more information.
          </Trans>
        ),
      };
    }
    if (isByokErrorCode(code, detail)) {
      return {
        label: t`Your BYOK provider rejected the request. Check your API key, provider status, and selected model in Configure Models.`,
        actions: [
          {
            text: t`Open settings`,
            onClick: () => appController.openSettings({ target: 'models', modelsTab: 'api-keys' }),
          },
        ],
      };
    }
    if (isClaudeAgentSdkConfigError(detail)) {
      return {
        label: t`Claude Agent SDK requires a valid provider API key. Add or update it in Configure Models before retrying.`,
        actions: [
          {
            text: t`Open settings`,
            onClick: () => appController.openSettings({ target: 'models', modelsTab: 'cli-agents' }),
          },
        ],
      };
    }
    if (code === 'LLM_API_UNAUTHORIZED') {
      return { label: t`The service rejected authentication. Check its credentials or configuration.` };
    }
    if (code === 'LLM_MODEL_NOT_FOUND') {
      return {
        label: t`The selected model is no longer available. Please switch to another model and try again.`,
      };
    }
    if (
      code === 'LLM_REQ_ERROR' &&
      detail?.startsWith('OpenAI-compatible request failed (402):')
    ) {
      return { label: i18n._(enterpriseCreditMessages.providerBillingUnavailable) };
    }
    if (code === 'LLM_MODEL_TOKEN_LIMIT_EXCEEDED') {
      return {
        label: t`This task has reached its context limit. Start a new task to continue.`,
        actions: [
          {
            text: t`New task`,
            onClick: () => project.selectSession(undefined),
          },
        ],
      };
    }
    if (code === 'CREDITS_EXHAUSTED') {
      return {
        label: i18n._(enterpriseCreditMessages.insufficient),
        actions: [
          {
            text: i18n._(enterpriseCreditMessages.request),
            onClick: () => setCreditRequestOpen(true),
          },
        ],
      };
    }
    if (code === 'FORBIDDEN_USER_ERROR') {
      return {
        label: t`Due to a violation of our policies, your Free Trial Credits have been suspended. Please activate a paid subscription for uninterrupted service.`,
      };
    }
    if (code === 'ACCOUNT_UNAVAILABLE') {
      return {
        label: (
          <span>
            We're unable to process this request because your account is currently in an unusual
            state. If you have any questions, please contact{' '}
            <a href='mailto:support@verdent.ai' className='text-blue-600 underline'>
              support@verdent.ai
            </a>
          </span>
        ),
      };
    }
    if (code === 'AGENT_DAEMON_CRASHED') {
      return {
        label: t`The agent daemon crashed. Please restart the application.`,
        actions: [{ text: t`Restart`, onClick: () => ipcService.client.reloadApp() }],
      };
    }
    if (code === 'CONTENT_POLICY_BLOCKED') {
      return {
        label: t`This request cannot continue because some content is restricted or unclear. Remove restricted content, clarify the legitimate purpose, and submit again.`,
      };
    }
    if (code === 'KNOWLEDGE_SCOPE_UNAVAILABLE') {
      return {
        label: t`The selected Knowledge scope is no longer available or you no longer have access. Remove the old @ mention and select it again.`,
      };
    }
    if (code === 'PROMPT_CACHE_DIAGNOSTIC_ERROR') {
      return {
        label:
          detail ||
          t`Prompt cache diagnostics detected an unstable cache state in local development. Check the prompt-cache logs before retrying.`,
      };
    }
    if (code === 'UPDATE_VERSION_REQUIRED') {
      return {
        label: (
          <Trans>
            Your current version of Verdent is outdated and may contain known blocking issues.
            Please update to the latest version by going to{' '}
            <strong>Settings → General → Updates</strong>, or download the latest version directly
            from{' '}
            <a
              href={WEBSITE_URL}
              target='_blank'
              rel='noopener noreferrer'
              className='inline-flex items-center gap-0.5 text-blue-600'
            >
              <EarthIcon size={14} aria-hidden='true' className='shrink-0' />
              https://www.verdent.ai/
            </a>
            .
          </Trans>
        ),
      };
    }
    if (
      code === 'UNKNOWN_ERROR' ||
      code === 'SERVER_ERROR' ||
      code === 'unknown' ||
      code === 'LLM_REQ_ERROR' ||
      code === 'MODEL_TOOL_CALL_ERR_LIMIT'
    ) {
      const isManagerSession = !!session && session === appController.managerSession.session;
      if (isManagerSession) {
        return {
          label: t`Something went wrong. Please roll back the message or /new and try again.`,
        };
      }
      return {
        label: t`An unexpected error occurred. Please start a new task and report the error log to help us improve.`,
      };
    }

    return { label: t`An error occurred. (1002)` };
  }, [i18n._, code, detail, project, session, chatboxRef, telemetryPage]);

  if (['stop', 'interrupt', 'success'].includes(code as string)) return null;
  const isCreditExhausted = code === 'CREDITS_EXHAUSTED';

  return (
    <>
      <SolidToolWrapper
        className={`my-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 !rounded-[12px] p-3 ${
          isCreditExhausted
            ? '!border-message-warning-border-v2 !bg-message-warning-background-v2'
            : ''
        }`}
      >
        <div className='flex min-w-0 flex-[1_1_320px] items-start gap-2'>
          {isCreditExhausted ? (
            <WarnLineIcon
              size={16}
              className='mt-0.5 size-4 shrink-0 text-status-warning-warning-v2'
            />
          ) : (
            <HintiLineIcon
              size={16}
              className='mt-0.5 size-4 shrink-0 text-black-clear-65-v2'
            />
          )}
          <div className='min-w-0 flex-1 text-[14px] font-normal leading-5 text-black-clear-85-v2'>
            {tipData.label}
          </div>
        </div>
        {tipData.actions && actionButtonVisible ? (
          <div className='ml-auto flex max-w-full flex-[0_1_auto] flex-wrap justify-end gap-1.5'>
            {tipData.actions.map((action, index) => (
              <Button
                key={index}
                variant={isCreditExhausted ? 'brand' : 'outline'}
                size={28}
                className='shrink-0 !font-normal [&_*]:!font-normal'
                onPress={action.onClick}
              >
                {action.text}
              </Button>
            ))}
          </div>
        ) : null}
      </SolidToolWrapper>
      {isCreditExhausted ? (
        <EnterpriseCreditRequestModal
          isOpen={creditRequestOpen}
          onClose={() => setCreditRequestOpen(false)}
        />
      ) : null}
    </>
  );
}
