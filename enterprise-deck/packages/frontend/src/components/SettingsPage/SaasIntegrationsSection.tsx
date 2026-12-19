import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Button } from '@verdent/design';
import { Input, LoadingLottie, Textarea } from '@verdent/design/v2';
import { CheckCircle2, ExternalLink, FolderPlus, Info, Library, Trash2, X } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { toastController } from '@/components/Toast';
import {
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
  WhatsappColorIcon,
} from '../../generated/icons';
import { appController } from '../../models/AppController';
import { ipcEvent, ipcService } from '../../services/IPCService';
import { mcpCacheService } from '../../services/MCPCacheService';
import {
  resolveIntegrationBaseUrl,
  resolveIntegrationPublicBaseUrl,
} from '../../utils/integrationBaseUrl';
import { loadMCPConfig } from '../../utils/mcpConfigLoader';
import { appViewModel } from '../AppViewModel';
import { DingTalkColorIcon } from '../common/DingTalkColorIcon';
import { DingTalkSetupGuide } from './DingTalkSetupGuide';
import { FeishuSetupGuide } from './FeishuSetupGuide';
import { withNgrokBypassHeader } from './integrationUtils';
import { getSelectableIntegrationProjects } from './SaasIntegrationProjectSelection';
import { SlackCloudSetupGuide } from './SlackCloudSetupGuide';
import { TelegramSetupGuide } from './TelegramSetupGuide';
import { WhatsAppSetupGuide } from './WhatsAppSetupGuide';
import { useTheme } from '../ThemeContext';

type ProviderId = 'slack' | 'feishu' | 'telegram' | 'whatsapp' | 'dingtalk';

interface ProviderStatus {
  connected?: boolean;
  external_id?: string;
  external_name?: string;
  display_phone_number?: string;
  provider?: ProviderId;
  channel_project_id?: number;
  workspace_id?: string;
  workspace_name?: string;
  team_name?: string;
  org_name?: string;
  user_name?: string;
  platform_type?: string;
  is_registered?: boolean;
}

interface FeishuManagedBot {
  app_id: string;
  bot_name: string;
  project_id?: number;
  workspace_id?: string;
  workspace_name?: string;
  channel_project_id?: number;
  channel_workspace_id?: string;
  channel_workspace_name?: string;
}

type FeishuBot = FeishuManagedBot;

interface FeishuAppBuilderStatus {
  bot_count?: number;
  bots?: FeishuManagedBot[];
}

interface TelegramManagedBot {
  bot_id: string;
  bot_name: string;
  bot_username?: string;
  project_id?: number;
  workspace_id?: string;
  workspace_name?: string;
  channel_project_id?: number;
  channel_workspace_id?: string;
  channel_workspace_name?: string;
}

type TelegramBot = TelegramManagedBot;

interface TelegramAppBuilderStatus {
  bot_count?: number;
  bots?: TelegramManagedBot[];
}

interface WhatsAppManagedPhone {
  phone_number_id: string;
  display_phone_number?: string;
  verified_name?: string;
  webhook_url?: string;
  webhook_verify_token?: string;
  graph_api_version?: string;
  code_verification_status?: string;
  platform_type?: string;
  quality_rating?: string;
  throughput_level?: string;
  is_registered?: boolean;
  project_id?: number;
  workspace_id?: string;
  workspace_name?: string;
  channel_project_id?: number;
  channel_workspace_id?: string;
  channel_workspace_name?: string;
}

type WhatsAppPhone = WhatsAppManagedPhone;

interface WhatsAppAppBuilderStatus {
  phone_count?: number;
  phones?: WhatsAppManagedPhone[];
}

interface DingTalkManagedBot {
  bot_id?: string;
  app_key?: string;
  bot_name?: string;
  project_id?: number;
  workspace_id?: string;
  workspace_name?: string;
  channel_project_id?: number;
  channel_workspace_id?: string;
  channel_workspace_name?: string;
}

type DingTalkBot = DingTalkManagedBot;

interface DingTalkAppBuilderStatus {
  bot_count?: number;
  bots?: DingTalkManagedBot[];
}

interface FeishuBotFormData {
  app_id: string;
  app_secret: string;
}

interface DingTalkBotFormData {
  app_key: string;
  app_secret: string;
}

interface TelegramBotFormData {
  bot_token: string;
}

interface WhatsAppPhoneFormData {
  phone_number_id: string;
  waba_id?: string;
  access_token: string;
  app_secret: string;
  webhook_verify_token: string;
  registration_pin?: string;
}

interface WhatsAppWebhookSetup {
  webhook_url: string;
  webhook_verify_token: string;
  expires_at?: number;
}

// Path C (云端 manual setup) 用：用户在 Slack 后台按 manifest 创建 app 后填回的 4 个字段。
interface SlackManualBotFormData {
  app_id: string;
  client_id: string;
  client_secret: string;
  signing_secret: string;
}

interface SlackManagedAppSummary {
  app_id: string;
  app_name?: string;
  installed?: boolean;
  install_url?: string;
  oauth_authorize_url?: string;
  channel_project_id?: number;
  channel_workspace_id?: string;
  source?: string;
}

interface SlackAppBuilderStatus {
  app_count?: number;
  apps?: SlackManagedAppSummary[];
}

interface ApiEnvelope<T> {
  data?: T;
  oauth_url?: string;
  install_url?: string;
  warning?: string;
}

type DingTalkMCPServerConfig = {
  type?: string;
  url?: string;
  command?: string;
  args?: unknown[];
  enabled?: boolean;
  [key: string]: unknown;
};

const BRAND_SLACK = 'Slack';
const BRAND_LARK = 'Lark';
const BRAND_TELEGRAM = 'Telegram';
const BRAND_DINGTALK = 'DingTalk';
const BRAND_WHATSAPP = 'WhatsApp';
const TERM_APP_ID = 'App ID';
const TERM_CLIENT_ID = 'Client ID';
const TERM_CLIENT_SECRET = 'Client Secret';
const TERM_SIGNING_SECRET = 'Signing Secret';
const TERM_APP_SECRET = 'App secret';
const TERM_APP_KEY = 'App key';
const TERM_PHONE_NUMBER_ID = 'Phone number ID';
const TERM_WABA_ID = 'WABA ID';
const TERM_ACCESS_TOKEN = 'Access token';
const TERM_WEBHOOK_VERIFY_TOKEN = 'Webhook verify token';
const TERM_REGISTRATION_PIN = 'Registration PIN';
const TERM_BOT_TOKEN = 'Bot token';
const TERM_CLOUD_API = 'Cloud API';
const TERM_HTTP_CALLBACKS = 'HTTP callbacks';
const TERM_IM = 'IM';
const TERM_INSTALL_URL = 'install URL';
const TERM_CLIENT_ID_APPKEY = 'Client ID (AppKey)';
const TERM_CLIENT_SECRET_APPSECRET = 'Client Secret (AppSecret)';
const TERM_SYSTEM_USER_ACCESS_TOKEN = 'Permanent System User access token';

const PROVIDERS: Array<{
  id: ProviderId;
  name: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'slack',
    name: BRAND_SLACK,
    icon: <SlackColorIcon className='h-9 w-9' />,
  },
  {
    id: 'feishu',
    name: BRAND_LARK,
    icon: <FeishuColorIcon className='h-9 w-9' />,
  },
  {
    id: 'telegram',
    name: BRAND_TELEGRAM,
    icon: <TelegramColorIcon className='h-9 w-9' />,
  },
];

function getProviderDescription(providerId: ProviderId): string {
  switch (providerId) {
    case 'slack':
      return t`Work with Cloud Agents from ${BRAND_SLACK}`;
    case 'feishu':
      return t`Work with Cloud Agents from ${BRAND_LARK}`;
    case 'telegram':
      return t`Work with Cloud Agents from ${BRAND_TELEGRAM}`;
    case 'dingtalk':
      return t`Work with Cloud Agents from ${BRAND_DINGTALK}`;
    case 'whatsapp':
      return t`Work with Cloud Agents from ${BRAND_WHATSAPP}`;
  }
}

const GUIDE_ACTION_BUTTON_CLASS =
  'flex h-8 min-w-[60px] items-center justify-center rounded-[4px] px-4 py-[6px] text-[13px] leading-5 font-semibold';
const GUIDE_INPUT_CLASSNAMES = { base: 'w-full' };
const DINGTALK_KNOWLEDGE_MCP_URL =
  'https://aihub.dingtalk.com/#/detail?mcpId=9730&detailType=marketMcpDetail';
const DINGTALK_DOCS_MCP_URL =
  'https://aihub.dingtalk.com/#/detail?instanceId=4645123&detailType=instanceMcpDetail&mcpId=9629';
const DINGTALK_DOCS_MCP_NAME_HINTS = [
  '钉钉知识库',
  '钉钉文档',
  'DingTalk Knowledge Base',
  'DingTalk Docs',
];
const DINGTALK_MCP_EXAMPLE_CONFIG = `{
  "mcpServers": {
    "钉钉知识库": {
      "type": "streamable-http",
      "url": "https://mcp-gw.dingtalk.com/server/..."
    },
    "钉钉文档": {
      "type": "streamable-http",
      "url": "https://mcp-gw.dingtalk.com/server/..."
    }
  }
}`;

function tryParseJSONObject(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function extractJSONObjects(value: string): Record<string, unknown>[] {
  const trimmed = value.trim();
  const direct = tryParseJSONObject(trimmed);
  if (direct) return [direct];

  const objects: Record<string, unknown>[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        const parsed = tryParseJSONObject(value.slice(start, i + 1));
        if (parsed) objects.push(parsed);
        start = -1;
      }
    }
  }
  return objects;
}

function parseDingTalkMCPServers(rawConfig: string): Record<string, DingTalkMCPServerConfig> {
  const parsedObjects = extractJSONObjects(rawConfig);
  const servers: Record<string, DingTalkMCPServerConfig> = {};

  for (const parsed of parsedObjects) {
    const wrappedServers = parsed.mcpServers;
    const candidates =
      wrappedServers && typeof wrappedServers === 'object' && !Array.isArray(wrappedServers)
        ? (wrappedServers as Record<string, unknown>)
        : parsed;
    for (const [name, value] of Object.entries(candidates)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const config = value as DingTalkMCPServerConfig;
      if (typeof config.url !== 'string' || config.url.trim() === '') continue;
      const serverName = name.trim();
      if (!serverName) continue;
      servers[serverName] = {
        ...config,
        type: typeof config.type === 'string' && config.type.trim() ? config.type : 'streamable-http',
        url: config.url.trim(),
        enabled: config.enabled !== false,
      };
    }
  }

  return servers;
}

function getConfiguredDingTalkDocsMCPNames(
  servers: Record<string, DingTalkMCPServerConfig> | undefined,
): string[] {
  if (!servers) return [];
  return Object.entries(servers)
    .filter(([name, config]) => {
      if (!config || config.enabled === false) return false;
      return DINGTALK_DOCS_MCP_NAME_HINTS.some(hint =>
        name.toLowerCase().includes(hint.toLowerCase()),
      );
    })
    .map(([name]) => name);
}

function GuideField({
  label,
  required,
  error,
  hint,
  children,
  idPrefix = '',
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
  idPrefix?: string;
}) {
  return (
    <div className='flex flex-col gap-1'>
      <label className='flex items-center gap-1 text-[12px] font-medium leading-4 text-black-clear-65-v2' data-testid={`${idPrefix}saas-integrations-section-label`}>
        <span>{label}</span>
        {required ? <span className='text-danger'>*</span> : null}
      </label>
      {children}
      {error ? (
        <p className='text-[11px] leading-4 text-danger'>{error}</p>
      ) : hint ? (
        <p className='text-[11px] leading-4 text-black-clear-45-v2'>{hint}</p>
      ) : null}
    </div>
  );
}

function resolveWebhookDisplayBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, '');
  if (normalized.endsWith('/integrationorigin')) {
    return normalized.slice(0, -'/integrationorigin'.length);
  }
  return normalized;
}

function generateWhatsAppRegistrationPIN(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const values = new Uint32Array(1);
    cryptoApi.getRandomValues(values);
    return String(100000 + (values[0] % 900000));
  }
  return String(100000 + Math.floor(Math.random() * 900000));
}

function normalizeWhatsAppRegistrationPIN(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

function whatsAppChatURL(displayPhoneNumber?: string | null): string {
  const digits = String(displayPhoneNumber || '').replace(/\D/g, '');
  if (!digits) return '';
  return `https://wa.me/${digits}?text=hello`;
}

const isConnected = (status: ProviderStatus | null) => {
  if (!status) return false;
  return Boolean(status.connected);
};

// Slack 走 Path C（用户按 manifest 模板手动建 app）：每个用户在 user_credential
// (provider=slack_app:<AppID>) 落多条凭据；UI 只展示"已绑到某个项目"的那条。
// 跟 feishu/telegram 完全同构——选第一个 channel_project_id/workspace_id 非空的 app。
const normalizeSlackStatus = (
  status: SlackAppBuilderStatus | null | undefined,
): ProviderStatus | null => {
  const boundApp = (status?.apps ?? []).find(
    app => Boolean(app.installed) && (!!app.channel_project_id || !!app.channel_workspace_id),
  );
  if (!boundApp) {
    return { connected: false, provider: 'slack' };
  }
  return {
    connected: true,
    provider: 'slack',
    external_id: boundApp.app_id,
    external_name: boundApp.app_name,
    channel_project_id: boundApp.channel_project_id,
    workspace_id: boundApp.channel_workspace_id,
  };
};

const normalizeFeishuStatus = (
  status: FeishuAppBuilderStatus | null | undefined,
): ProviderStatus | null => {
  const boundBot = (status?.bots ?? []).find(
    bot => !!bot.channel_project_id || !!bot.channel_workspace_id,
  );
  return {
    connected: !!boundBot,
    external_id: boundBot?.app_id,
    external_name:
      boundBot?.channel_workspace_name ||
      (boundBot?.channel_project_id ? `Project ${boundBot.channel_project_id}` : undefined),
    provider: 'feishu',
    channel_project_id: boundBot?.channel_project_id,
    workspace_id: boundBot?.channel_workspace_id,
    workspace_name: boundBot?.channel_workspace_name,
  };
};

const normalizeTelegramStatus = (
  status: TelegramAppBuilderStatus | null | undefined,
): ProviderStatus | null => {
  const boundBot = (status?.bots ?? []).find(
    bot => !!bot.channel_project_id || !!bot.channel_workspace_id,
  );
  return {
    connected: !!boundBot,
    external_id: boundBot?.bot_id,
    external_name:
      boundBot?.channel_workspace_name ||
      (boundBot?.channel_project_id ? `Project ${boundBot.channel_project_id}` : undefined),
    provider: 'telegram',
    channel_project_id: boundBot?.channel_project_id,
    workspace_id: boundBot?.channel_workspace_id,
    workspace_name: boundBot?.channel_workspace_name,
  };
};

const normalizeWhatsAppStatus = (
  status: WhatsAppAppBuilderStatus | null | undefined,
): ProviderStatus | null => {
  const boundPhone = (status?.phones ?? []).find(
    phone => !!phone.channel_project_id || !!phone.channel_workspace_id,
  );
  const registered = boundPhone?.is_registered ?? true;
  return {
    connected: !!boundPhone && registered,
    external_id: boundPhone?.phone_number_id,
    external_name:
      boundPhone?.verified_name ||
      boundPhone?.display_phone_number ||
      boundPhone?.channel_workspace_name ||
      (boundPhone?.channel_project_id ? `Project ${boundPhone.channel_project_id}` : undefined),
    display_phone_number: boundPhone?.display_phone_number,
    provider: 'whatsapp',
    channel_project_id: boundPhone?.channel_project_id,
    workspace_id: boundPhone?.channel_workspace_id,
    workspace_name: boundPhone?.channel_workspace_name,
    platform_type: boundPhone?.platform_type,
    is_registered: boundPhone?.is_registered,
  };
};

const normalizeDingTalkStatus = (
  status: DingTalkAppBuilderStatus | null | undefined,
): ProviderStatus | null => {
  const boundBot = (status?.bots ?? []).find(
    bot => !!bot.channel_project_id || !!bot.channel_workspace_id,
  );
  return {
    connected: !!boundBot,
    external_id: boundBot?.bot_id ?? boundBot?.app_key,
    external_name:
      boundBot?.channel_workspace_name ||
      boundBot?.bot_name ||
      (boundBot?.channel_project_id ? `Project ${boundBot.channel_project_id}` : undefined),
    provider: 'dingtalk',
    channel_project_id: boundBot?.channel_project_id,
    workspace_id: boundBot?.channel_workspace_id,
    workspace_name: boundBot?.channel_workspace_name,
  };
};

function useSaasIntegrationApi() {
  const baseUrl = resolveIntegrationBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );
  const publicBaseUrl = resolveIntegrationPublicBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );

  const headers = useMemo(
    () => withNgrokBypassHeader(baseUrl, { 'Content-Type': 'application/json' }),
    [baseUrl],
  );

  const request = useCallback(
    async <T,>(path: string, options?: RequestInit): Promise<ApiEnvelope<T>> => {
      const requestOptions = options ?? {};
      const response = await fetch(`${baseUrl}${path}`, {
        ...requestOptions,
        credentials: 'include',
        headers: {
          ...headers,
          ...(requestOptions.headers as Record<string, string> | undefined),
        },
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(text || `API ${response.status}`);
      }
      return response.json() as Promise<ApiEnvelope<T>>;
    },
    [baseUrl, headers],
  );

  const providerPath = useCallback(
    (provider: ProviderId, action: 'status' | 'disconnect' | 'oauth/initiate') => {
      // IM provider 的 status 统一走 /:provider/app-builder/status。
      // slack 走 Path C (manual cloud) 后跟 feishu/telegram/whatsapp 同构。
      if (action === 'status') return `/${provider}/app-builder/status`;
      return `/${provider}/${action}`;
    },
    [],
  );

  return { request, providerPath, baseUrl, publicBaseUrl };
}

function ChannelLoading({ className = 'h-4 w-4' }: { className?: string }) {
  const { theme } = useTheme();
  return <LoadingLottie theme={theme} className={className} />;
}

function ProviderRow({
  provider,
  status,
  loading,
  connecting,
  removing,
  onConnect,
  onDisconnect,
  onRowClick,
  connectContent,
  switchContent,
}: {
  provider: {
    id: ProviderId;
    name: string;
    icon: React.ReactNode;
  };
  status: ProviderStatus | null;
  loading: boolean;
  connecting: boolean;
  removing: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onRowClick?: () => void;
  connectContent?: React.ReactNode;
  switchContent?: React.ReactNode;
}) {
  useLingui();
  const connected = isConnected(status);
  const providerDescription = getProviderDescription(provider.id);
  return (
    <div className='flex flex-col'>
      <div
        className={`channel-card box-border flex h-[64px] items-center gap-2 rounded-[6px] border border-black-clear-4-v2 bg-background-feed-AI-background-v2 py-[14px] pl-3 pr-5 ${
          onRowClick ? 'cursor-pointer transition-colors' : ''
        }`}
        onClick={event => {
          if (!onRowClick) return;
          event.preventDefault();
          onRowClick();
        }}
      >
        <div className='flex min-w-0 flex-1 items-center gap-2'>
          <div className='flex h-9 w-9 shrink-0 items-center justify-center'>{provider.icon}</div>
          <div className='min-w-0 flex-1'>
            <div className='channel-card-title text-[12px] font-semibold leading-[18px] text-black-clear-85-v2'>
              {provider.name}
            </div>
            <div className='channel-card-description truncate text-[12px] leading-[18px] text-black-clear-55-v2'>
              {providerDescription}
            </div>
          </div>
        </div>
        {loading ? (
          <ChannelLoading />
        ) : connected ? (
          <div className='flex shrink-0 items-center gap-3'>
            <button
              type='button'
              aria-label={t`Remove ${provider.name} channel`}
              className='flex h-[15px] w-[15px] items-center justify-center rounded-[3px] text-black-clear-65-v2 transition-colors hover:text-danger disabled:pointer-events-none disabled:opacity-45'
              disabled={removing || connecting}
              onClick={event => {
                event.preventDefault();
                event.stopPropagation();
                onDisconnect();
              }}
              data-testid={`saas-integrations-section-button-${provider.id}-remove-channel`}
            >
              {removing ? <ChannelLoading /> : <Trash2 className='h-[13.5px] w-[13.5px]' />}
            </button>
            {switchContent}
          </div>
        ) : connectContent ? (
          connectContent
        ) : (
          <button
            type='button'
            className='channel-action-button flex h-[24px] min-w-[48px] items-center justify-center rounded-[3px] bg-button-solid-main-v2 px-3 py-[3px] text-[12px] font-medium leading-[18px] text-white-clear-100-v2 transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45'
            disabled={connecting}
            onClick={event => {
              event.preventDefault();
              event.stopPropagation();
              onConnect();
            }}
            data-testid={`saas-integrations-section-button-${provider.id}-connect`}
          >
            {connecting ? <ChannelLoading /> : t`Connect`}
          </button>
        )}
      </div>
    </div>
  );
}

function ConnectButton({
  loading,
  onClick,
  idPrefix,
}: {
  loading: boolean;
  onClick: () => void;
  idPrefix: string;
}) {
  useLingui();
  return (
    <button
      type='button'
      className='channel-action-button flex h-[24px] min-w-[48px] items-center justify-center rounded-[3px] bg-button-solid-main-v2 px-3 py-[3px] text-[12px] font-medium leading-[18px] text-white-clear-100-v2 transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45'
      disabled={loading}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
     data-testid={`${idPrefix}saas-integrations-section-button-2`}>
      {loading ? <ChannelLoading /> : <span className='flex items-center gap-1'>{t`Connect`}</span>}
    </button>
  );
}

function DingTalkDocsMCPButton({
  configured,
  onClick,
  idPrefix = '',
}: {
  configured: boolean;
  onClick: () => void;
  idPrefix?: string;
}) {
  return (
    <button
      type='button'
      title={configured ? 'Docs MCP is ready. Click to update config.' : 'Add DingTalk Docs MCP'}
      className={`channel-action-button flex h-[24px] min-w-[74px] items-center justify-center gap-1 rounded-[3px] border px-2.5 py-[3px] text-[12px] font-medium leading-[18px] transition-colors ${
        configured
          ? 'border-success/25 bg-success/10 text-success hover:bg-success/15'
          : 'border-black-clear-10-v2 bg-background-layout-v2 text-black-clear-75-v2 hover:bg-black-clear-4-v2'
      }`}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
     data-testid={`${idPrefix}saas-integrations-section-button-configured-docs-mcp-is-ready-click-to-update-config-add-dingtalk-docs-mcp`}>
      {configured ? (
        <CheckCircle2 className='h-3.5 w-3.5 shrink-0' />
      ) : (
        <Library className='h-3.5 w-3.5 shrink-0' />
      )}
      <span className='truncate'>{configured ? 'Docs MCP ready' : 'Docs MCP'}</span>
    </button>
  );
}

function DingTalkDocsMCPDialog({
  importing,
  onClose,
  onImport,
}: {
  importing: boolean;
  onClose: () => void;
  onImport: (servers: Record<string, DingTalkMCPServerConfig>) => Promise<void>;
}) {
  const [rawKnowledgeConfig, setRawKnowledgeConfig] = useState('');
  const [rawDocsConfig, setRawDocsConfig] = useState('');
  const [error, setError] = useState<string | null>(null);
  const parsedServers = useMemo(
    () => ({
      ...parseDingTalkMCPServers(rawKnowledgeConfig),
      ...parseDingTalkMCPServers(rawDocsConfig),
    }),
    [rawKnowledgeConfig, rawDocsConfig],
  );
  const serverNames = Object.keys(parsedServers);

  const handleImport = async () => {
    if (serverNames.length === 0) {
      setError('Paste a JSON config that contains at least one MCP server URL.');
      return;
    }
    setError(null);
    await onImport(parsedServers);
  };

  return createPortal(
    <div
      className='fixed inset-0 z-[1100] flex items-center justify-center bg-black/35 px-4'
      role='presentation'
      onMouseDown={event => {
        if (event.target === event.currentTarget && !importing) onClose();
      }}
    >
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='dingtalk-docs-mcp-title'
        className='w-full max-w-[680px] overflow-hidden rounded-lg border border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 shadow-[0px_18px_48px_rgba(0,0,0,0.22)]'
      >
        <div className='flex items-start justify-between gap-3 border-b border-black-clear-6-v2 px-5 py-4'>
          <div className='min-w-0'>
            <div className='flex items-center gap-2'>
              <DingTalkColorIcon className='h-7 w-7 shrink-0' />
              <div
                id='dingtalk-docs-mcp-title'
                className='text-[15px] font-semibold leading-6 text-black-clear-85-v2'
              >
                DingTalk Docs MCP
              </div>
            </div>
            <div className='mt-1 text-[12px] leading-4 text-black-clear-45-v2'>
              Paste one or both official MCP JSON configs, then add them together.
            </div>
          </div>
          <button
            type='button'
            aria-label='Close'
            className='flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-black-clear-45-v2 transition-colors hover:bg-black-clear-6-v2 hover:text-black-clear-85-v2 disabled:pointer-events-none disabled:opacity-45'
            disabled={importing}
            onClick={onClose}
           data-testid='saas-integrations-section-button-close'>
            <X className='h-4 w-4' />
          </button>
        </div>

        <div className='px-5 py-4'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='flex min-h-0 flex-col gap-2'>
              <a
                href={DINGTALK_KNOWLEDGE_MCP_URL}
                target='_blank'
                rel='noreferrer'
                className='rounded-[6px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-3 transition-colors hover:bg-black-clear-4-v2'
               data-testid='saas-integrations-section-a-dingtalk-knowledge-base-mcp'>
                <div className='flex items-center justify-between gap-2 text-[12px] font-semibold leading-4 text-black-clear-85-v2'>
                  <span>DingTalk Knowledge Base MCP</span>
                  <ExternalLink className='h-3.5 w-3.5 shrink-0' />
                </div>
                <p className='mt-1 text-[12px] leading-4 text-black-clear-45-v2'>
                  Open the page, click Get MCP server config, then copy the JSON config.
                </p>
              </a>
              <Textarea
                value={rawKnowledgeConfig}
                onValueChange={value => {
                  setRawKnowledgeConfig(value);
                  if (error) setError(null);
                }}
                minRows={10}
                maxRows={14}
                placeholder='Paste DingTalk Knowledge Base MCP JSON config'
                isDisabled={importing}
                classNames={{ input: 'font-mono' }}
              />
            </div>
            <div className='flex min-h-0 flex-col gap-2'>
              <a
                href={DINGTALK_DOCS_MCP_URL}
                target='_blank'
                rel='noreferrer'
                className='rounded-[6px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-3 transition-colors hover:bg-black-clear-4-v2'
               data-testid='saas-integrations-section-a-dingtalk-docs-mcp-paste'>
                <div className='flex items-center justify-between gap-2 text-[12px] font-semibold leading-4 text-black-clear-85-v2'>
                  <span>DingTalk Docs MCP</span>
                  <ExternalLink className='h-3.5 w-3.5 shrink-0' />
                </div>
                <p className='mt-1 text-[12px] leading-4 text-black-clear-45-v2'>
                  Paste this config too if you want document read/write and block editing.
                </p>
              </a>
              <Textarea
                value={rawDocsConfig}
                onValueChange={value => {
                  setRawDocsConfig(value);
                  if (error) setError(null);
                }}
                minRows={10}
                maxRows={14}
                placeholder='Paste DingTalk Docs MCP JSON config'
                isDisabled={importing}
                classNames={{ input: 'font-mono' }}
              />
            </div>
          </div>

          <div className='mt-3 flex items-center justify-between gap-3'>
            <div className='min-w-0 text-[12px] leading-4'>
              {error ? (
                <span className='text-danger'>{error}</span>
              ) : serverNames.length > 0 ? (
                <span className='text-black-clear-55-v2'>
                  Ready to add: {serverNames.join(', ')}
                </span>
              ) : (
                <span className='text-black-clear-45-v2'>
                  The pasted key is sensitive and will be stored as an MCP credential.
                </span>
              )}
            </div>
          </div>

          <details className='mt-3 text-[12px] leading-4 text-black-clear-45-v2'>
            <summary className='cursor-pointer select-none text-black-clear-55-v2'>Example JSON shape</summary>
            <pre className='mt-2 max-h-[140px] overflow-auto rounded-[6px] border border-black-clear-6-v2 bg-background-feed-AI-background-v2 p-3 font-mono text-[11px] leading-4 text-black-clear-55-v2'>
              {DINGTALK_MCP_EXAMPLE_CONFIG}
            </pre>
          </details>
        </div>

        <div className='flex items-center justify-end gap-2 border-t border-black-clear-6-v2 px-5 py-3'>
          <Button
            size='sm'
            variant='light'
            className={`${GUIDE_ACTION_BUTTON_CLASS} text-black-clear-65-v2`}
            isDisabled={importing}
            onPress={onClose}
          >
            Cancel
          </Button>
          <Button
            size='sm'
            color='primary'
            className={GUIDE_ACTION_BUTTON_CLASS}
            isLoading={importing}
            isDisabled={importing || serverNames.length === 0}
            onPress={handleImport}
          >
            Add
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SwitchButton({
  loading,
  onClick,
  idPrefix,
}: {
  loading: boolean;
  onClick: () => void;
  idPrefix: string;
}) {
  useLingui();
  return (
    <button
      type='button'
      className='channel-action-button flex h-[24px] min-w-[48px] items-center justify-center rounded-[3px] bg-black-clear-6-v2 px-3 py-[3px] text-[12px] font-medium leading-[18px] text-black-clear-85-v2 transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45'
      disabled={loading}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
            data-testid={`${idPrefix}saas-integrations-section-button-3`}>
      {loading ? <ChannelLoading /> : <span className='flex items-center gap-1'>{t`Switch`}</span>}
    </button>
  );
}

function SelectProjectPopover({
  isOpen,
  mode = 'connect',
  currentProjectId = null,
  triggerLoading = false,
  selectedProjectId,
  onSelectedProjectIdChange,
  onOpenChange,
  onContinue,
  idPrefix,
}: {
  isOpen: boolean;
  mode?: 'connect' | 'switch';
  currentProjectId?: number | null;
  triggerLoading?: boolean;
  selectedProjectId: number | null;
  onSelectedProjectIdChange: (projectId: number | null) => void;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
  idPrefix: string;
}) {
  useLingui();
  const projects = getSelectableIntegrationProjects(
    appController.projects,
    appController.managerProject?.id,
  );
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    width: number;
    maxHeight: number;
    listMaxHeight: number;
  } | null>(null);
  const isSwitchMode = mode === 'switch';
  const popoverTitle = isSwitchMode ? t`Switch project` : t`Select project`;
  const popoverDescription = isSwitchMode
    ? t`Select another project to connect this channel.`
    : t`Choose or create a project to connect this channel.`;
  const continueDisabled =
    !selectedProjectId || (isSwitchMode && selectedProjectId === currentProjectId);

  const updatePosition = useCallback(() => {
    const node = triggerRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const gap = 8;
    const margin = viewportWidth < 320 ? 8 : 16;
    const preferredWidth = 336;
    const width = Math.min(preferredWidth, Math.max(220, viewportWidth - margin * 2));
    const preferredHeight = 360;
    const minUsableHeight = 220;
    const belowSpace = viewportHeight - rect.bottom - gap - margin;
    const aboveSpace = rect.top - gap - margin;
    const openBelow = belowSpace >= minUsableHeight || belowSpace >= aboveSpace;
    const availableHeight = Math.max(openBelow ? belowSpace : aboveSpace, minUsableHeight);
    const maxHeight = Math.min(preferredHeight, availableHeight);
    const fixedContentHeight = 220;
    const listMaxHeight = Math.max(64, Math.min(220, maxHeight - fixedContentHeight));
    const desiredRight = viewportWidth - rect.right;
    const maxRight = Math.max(margin, viewportWidth - width - margin);
    const right = Math.max(margin, Math.min(desiredRight, maxRight));

    setPosition({
      top: openBelow ? rect.bottom + gap : undefined,
      bottom: openBelow ? undefined : viewportHeight - rect.top + gap,
      right,
      width,
      maxHeight,
      listMaxHeight,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const handle = () => updatePosition();
    window.addEventListener('resize', handle);
    window.addEventListener('scroll', handle, true);
    return () => {
      window.removeEventListener('resize', handle);
      window.removeEventListener('scroll', handle, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleDown = (event: MouseEvent) => {
      const node = triggerRef.current;
      const target = event.target as Node | null;
      if (!target) return;
      if (node && node.contains(target)) return;
      const popover = document.getElementById('select-project-popover-content');
      if (popover && popover.contains(target)) return;
      onOpenChange(false);
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, [isOpen, onOpenChange]);

  const handleNewProject = () => {
    onOpenChange(false);
    window.setTimeout(() => {
      appViewModel.openCreateProject('local', project => {
        const projectId = project?.id;
        if (projectId) {
          onSelectedProjectIdChange(projectId);
          onOpenChange(true);
        }
      });
    }, 0);
  };

  useEffect(() => {
    if (!isOpen || selectedProjectId || projects.length === 0) return;
    onSelectedProjectIdChange(projects[0].projectId);
  }, [isOpen, onSelectedProjectIdChange, selectedProjectId, projects]);

  return (
    <div className='relative' ref={triggerRef}>
      {isSwitchMode ? (
        <SwitchButton
          loading={triggerLoading}
          onClick={() => onOpenChange(!isOpen)}
          idPrefix={`${idPrefix}switch-`}
        />
      ) : (
        <ConnectButton loading={triggerLoading} onClick={() => onOpenChange(!isOpen)} idPrefix={`${idPrefix}select-project-`} />
      )}
      {isOpen && position
        ? createPortal(
            <div
              id='select-project-popover-content'
              style={{
                position: 'fixed',
                top: position.top,
                bottom: position.bottom,
                right: position.right,
                maxHeight: position.maxHeight,
                width: position.width,
                zIndex: 1000,
              }}
              className='flex overflow-hidden rounded-lg border border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 shadow-[0px_12px_32px_rgba(0,0,0,0.16)]'
            >
              <div className='flex min-h-0 w-full flex-col'>
                <div className='px-4 pb-4 pt-4'>
                  <div className='text-[15px] font-semibold leading-6 text-black-clear-85-v2'>
                    {popoverTitle}
                  </div>
                  <p className='mt-1 text-[13px] leading-5 text-black-clear-45-v2'>
                    {popoverDescription}
                  </p>
                </div>
                {projects.length > 0 ? (
                  <div
                    className='min-h-[40px] flex-1 space-y-1 overflow-y-auto px-2 pb-2'
                    style={{ maxHeight: position.listMaxHeight }}
                  >
                    {projects.map(item => {
                      const selected = selectedProjectId === item.projectId;
                      const isCurrent = isSwitchMode && currentProjectId === item.projectId;
                      return (
                        <button
                          type='button'
                          key={item.projectId}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition-colors ${
                            selected ? 'bg-black-clear-10-v2' : 'hover:bg-black-clear-4-v2'
                          }`}
                          onClick={() => onSelectedProjectIdChange(item.projectId)}
                         data-testid={`saas-integrations-section-button-${item.projectId}`}>
                          <div className='min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                            {item.projectLabel}
                          </div>
                          {isCurrent ? (
                            <span className='shrink-0 rounded-[4px] bg-black-clear-6-v2 px-1.5 py-[1px] text-[11px] font-medium leading-4 text-black-clear-65-v2'>
                              {t`Current`}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className='flex items-center gap-2 px-4 pb-6 pt-5 text-[13px] font-medium leading-5 text-black-clear-45-v2'>
                    <Info className='h-4 w-4 shrink-0' />
                    {t`No projects`}
                  </div>
                )}
                <div className='shrink-0 border-t border-black-clear-6-v2 p-2'>
                  <button
                    type='button'
                    className='flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-[13px] font-medium leading-5 text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2'
                    onClick={handleNewProject}
                   data-testid={`${idPrefix}saas-integrations-section-button-5`}>
                    <FolderPlus className='h-4 w-4 shrink-0 text-black-clear-65-v2' />
                    <span>{t`New project`}</span>
                  </button>
                  {projects.length > 0 ? (
                    <div className='mt-2 flex items-center justify-end gap-2 px-1'>
                      <Button size='sm' variant='light' onPress={() => onOpenChange(false)}>
                        {t`Cancel`}
                      </Button>
                      <button
                        type='button'
                        className='channel-action-button flex h-[24px] min-w-[48px] items-center justify-center rounded-[3px] bg-button-solid-main-v2 px-3 py-[3px] text-[12px] font-medium leading-[18px] text-white-clear-100-v2 transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45'
                        disabled={continueDisabled}
                        onClick={onContinue}
                       data-testid={`${idPrefix}saas-integrations-section-button-6`}>
                        {t`Continue`}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function WhatsAppTestChatDialog({
  status,
  onClose,
}: {
  status: ProviderStatus;
  onClose: () => void;
}) {
  useLingui();
  const chatURL = whatsAppChatURL(status.display_phone_number || status.external_name);
  const handleOpenTestChat = () => {
    if (!chatURL) return;
    window.open(chatURL, '_blank', 'noopener,noreferrer');
  };
  const handleCopyLink = () => {
    if (!chatURL) return;
    navigator.clipboard.writeText(chatURL).then(
      () => toastController.success({ title: t`Copied` }),
      error => toastController.error({ title: t`Failed to copy`, error }),
    );
  };

  return createPortal(
    <div
      className='fixed inset-0 z-[1100] flex items-center justify-center bg-black/35 px-4'
      role='presentation'
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='whatsapp-test-chat-title'
        className='w-full max-w-[360px] rounded-lg border border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-5 shadow-[0px_18px_48px_rgba(0,0,0,0.22)]'
      >
        <div className='flex items-start justify-between gap-3'>
          <div className='min-w-0'>
            <div
              id='whatsapp-test-chat-title'
              className='text-[15px] font-semibold leading-6 text-black-clear-85-v2'
            >
              {t`${BRAND_WHATSAPP} connected`}
            </div>
            <div className='mt-3 min-w-0'>
              <div className='truncate text-[13px] font-semibold leading-5 text-black-clear-85-v2'>
                {status.external_name || BRAND_WHATSAPP}
              </div>
              {status.display_phone_number ? (
                <div className='truncate text-[13px] leading-5 text-black-clear-55-v2'>
                  {status.display_phone_number}
                </div>
              ) : null}
            </div>
          </div>
          <button
            type='button'
            aria-label={t`Close`}
            className='flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-black-clear-45-v2 transition-colors hover:bg-black-clear-6-v2 hover:text-black-clear-85-v2'
            onClick={onClose}
           data-testid='saas-integrations-section-button-t-close'>
            <X className='h-4 w-4' />
          </button>
        </div>

        <p className='mt-4 text-[13px] leading-5 text-black-clear-55-v2'>
          {t`Use another ${BRAND_WHATSAPP} account to start a chat with this channel.`}
        </p>

        <div className='mt-5 flex items-center justify-end gap-2'>
          <Button
            size='sm'
            variant='light'
            className={`${GUIDE_ACTION_BUTTON_CLASS} text-black-clear-65-v2`}
            isDisabled={!chatURL}
            onPress={handleCopyLink}
          >
            {t`Copy link`}
          </Button>
          <Button
            size='sm'
            color='primary'
            className={GUIDE_ACTION_BUTTON_CLASS}
            isDisabled={!chatURL}
            onPress={handleOpenTestChat}
          >
            {t`Open test chat`}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ChannelSetupModal({
  provider,
  projectId,
  integrationBaseUrl,
  integrationPublicBaseUrl,
  creating,
  onClose,
  onCreateFeishuBot,
  onCreateDingTalkBot,
  onCreateTelegramBot,
  onCreateWhatsAppPhone,
  onRegisterSlackApp,
}: {
  provider: Extract<ProviderId, 'slack' | 'feishu' | 'telegram' | 'whatsapp' | 'dingtalk'>;
  projectId: number | null;
  integrationBaseUrl: string;
  integrationPublicBaseUrl: string;
  creating: boolean;
  onClose: () => void;
  onCreateFeishuBot: (data: FeishuBotFormData) => Promise<void>;
  onCreateDingTalkBot: (data: DingTalkBotFormData) => Promise<void>;
  onCreateTelegramBot: (data: TelegramBotFormData) => Promise<void>;
  onCreateWhatsAppPhone: (data: WhatsAppPhoneFormData) => Promise<void>;
  onRegisterSlackApp: (data: SlackManualBotFormData) => Promise<void>;
}) {
  useLingui();
  const { request } = useSaasIntegrationApi();
  const isFeishu = provider === 'feishu';
  const isSlack = provider === 'slack';
  const isWhatsApp = provider === 'whatsapp';
  const isDingTalk = provider === 'dingtalk';
  const Icon = isSlack
    ? SlackColorIcon
    : isFeishu
      ? FeishuColorIcon
      : isWhatsApp
        ? WhatsappColorIcon
        : isDingTalk
          ? DingTalkColorIcon
          : TelegramColorIcon;
  const [feishuAppId, setFeishuAppId] = useState('');
  const [feishuAppSecret, setFeishuAppSecret] = useState('');
  const [dingTalkAppKey, setDingTalkAppKey] = useState('');
  const [dingTalkAppSecret, setDingTalkAppSecret] = useState('');
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [whatsAppPhoneNumberId, setWhatsAppPhoneNumberId] = useState('');
  const [whatsAppWABAId, setWhatsAppWABAId] = useState('');
  const [whatsAppAccessToken, setWhatsAppAccessToken] = useState('');
  const [whatsAppAppSecret, setWhatsAppAppSecret] = useState('');
  const [whatsAppVerifyToken, setWhatsAppVerifyToken] = useState('');
  const [whatsAppPreparedWebhookURL, setWhatsAppPreparedWebhookURL] = useState('');
  const [whatsAppWebhookSetupLoading, setWhatsAppWebhookSetupLoading] = useState(false);
  const [whatsAppWebhookSetupError, setWhatsAppWebhookSetupError] = useState('');
  const [whatsAppRegistrationPin, setWhatsAppRegistrationPin] = useState('');
  const [slackAppId, setSlackAppId] = useState('');
  const [slackClientId, setSlackClientId] = useState('');
  const [slackClientSecret, setSlackClientSecret] = useState('');
  const [slackSigningSecret, setSlackSigningSecret] = useState('');
  const [slackManifest, setSlackManifest] = useState('');
  const [slackManifestLoading, setSlackManifestLoading] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const clearFormError = useCallback((field: string) => {
    setFormErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  useEffect(() => {
    setFeishuAppId('');
    setFeishuAppSecret('');
    setDingTalkAppKey('');
    setDingTalkAppSecret('');
    setTelegramBotToken('');
    setWhatsAppPhoneNumberId('');
    setWhatsAppWABAId('');
    setWhatsAppAccessToken('');
    setWhatsAppAppSecret('');
    setWhatsAppVerifyToken('');
    setWhatsAppPreparedWebhookURL('');
    setWhatsAppWebhookSetupError('');
    setWhatsAppRegistrationPin('');
    setSlackAppId('');
    setSlackClientId('');
    setSlackClientSecret('');
    setSlackSigningSecret('');
    setFormErrors({});
  }, [provider]);

  const prepareWhatsAppWebhookSetup = useCallback(() => {
    if (provider !== 'whatsapp') return () => {};
    let cancelled = false;
    setWhatsAppWebhookSetupLoading(true);
    setWhatsAppWebhookSetupError('');
    void request<WhatsAppWebhookSetup>('/whatsapp/app-builder/webhook-token', {
      method: 'POST',
      body: JSON.stringify({ source: 'channel' }),
    })
      .then(payload => {
        if (cancelled) return;
        setWhatsAppVerifyToken(payload.data?.webhook_verify_token ?? '');
        setWhatsAppPreparedWebhookURL(payload.data?.webhook_url ?? '');
        if (!payload.data?.webhook_verify_token) {
          setWhatsAppWebhookSetupError(t`Verify token was not returned. Please retry.`);
        }
      })
      .catch(error => {
        if (cancelled) return;
        setWhatsAppVerifyToken('');
        setWhatsAppPreparedWebhookURL('');
        setWhatsAppWebhookSetupError(
          t`Failed to prepare verify token. Please retry after integration is updated.`,
        );
        toastController.error({
          title: t`Failed to prepare ${BRAND_WHATSAPP} webhook token`,
          error,
        });
      })
      .finally(() => {
        if (cancelled) return;
        setWhatsAppWebhookSetupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [provider, request]);

  useEffect(() => {
    if (provider !== 'whatsapp') return;
    return prepareWhatsAppWebhookSetup();
  }, [provider, prepareWhatsAppWebhookSetup]);

  // 仅在切到 slack 时拉一次 manifest 模板，避免每次 keystroke 重发请求。
  // baseUrl 默认值跟外层 useSaasIntegrationApi 一致；这里直接 fetch 是因为
  // ChannelSetupModal 本来就接受 integrationBaseUrl 作为 prop，行为最稳定。
  useEffect(() => {
    if (provider !== 'slack') return;
    let cancelled = false;
    setSlackManifestLoading(true);
    const headers = withNgrokBypassHeader(integrationBaseUrl, {});
    fetch(`${integrationBaseUrl}/slack/app-builder/manifest-template?app_name=Verdent`, {
      credentials: 'include',
      headers,
    })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(payload => {
        if (cancelled) return;
        const manifest = (payload?.data?.manifest as string | undefined) ?? '';
        setSlackManifest(manifest);
      })
      .catch(() => {
        if (cancelled) return;
        setSlackManifest('');
      })
      .finally(() => {
        if (cancelled) return;
        setSlackManifestLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [provider, integrationBaseUrl]);

  const webhookDisplayBaseUrl = resolveWebhookDisplayBaseUrl(integrationBaseUrl);
  const trimmedFeishuAppId = feishuAppId.trim();
  const feishuWebhookURL = trimmedFeishuAppId
    ? `${webhookDisplayBaseUrl}/feishu/bots/${encodeURIComponent(trimmedFeishuAppId)}/webhook`
    : '';
  const trimmedDingTalkAppKey = dingTalkAppKey.trim();
  const dingTalkWebhookURL = trimmedDingTalkAppKey
    ? `${webhookDisplayBaseUrl}/dingtalk/bots/${encodeURIComponent(trimmedDingTalkAppKey)}/webhook`
    : '';
  const whatsAppWebhookURL = `${integrationPublicBaseUrl}/whatsapp/webhook`;
  const header = isSlack
    ? {
        title: t`Connect Your ${BRAND_SLACK} App`,
        description: t`Create the ${BRAND_SLACK} app in your workspace with the manifest below, then paste the credentials. Takes about 3 minutes.`,
      }
    : isFeishu
      ? {
          title: t`Create Your ${BRAND_LARK} Bot`,
          description: t`Follow these steps in ${BRAND_LARK}. It takes about 2 minutes.`,
        }
      : isWhatsApp
        ? {
            title: t`Connect Your ${BRAND_WHATSAPP} Business Number`,
            description: t`Connect a ${BRAND_WHATSAPP} Business Platform number as a Verdent channel.`,
          }
        : isDingTalk
          ? {
              title: t`Create Your ${BRAND_DINGTALK} Bot`,
              description: t`Connect a ${BRAND_DINGTALK} robot to Cloud Agents with ${TERM_HTTP_CALLBACKS}.`,
            }
          : {
              title: t`Create Your ${BRAND_TELEGRAM} Bot`,
              description: t`Follow these steps in ${BRAND_TELEGRAM}. It takes about 30 seconds.`,
            };

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};
    const requireField = (field: string, value: string, label: string) => {
      if (!value.trim()) {
        nextErrors[field] = t`${label} is required.`;
      }
    };

    if (isSlack) {
      requireField('slackAppId', slackAppId, TERM_APP_ID);
      requireField('slackClientId', slackClientId, TERM_CLIENT_ID);
      requireField('slackClientSecret', slackClientSecret, TERM_CLIENT_SECRET);
      requireField('slackSigningSecret', slackSigningSecret, TERM_SIGNING_SECRET);
    } else if (isFeishu) {
      requireField('feishuAppId', feishuAppId, TERM_APP_ID);
      requireField('feishuAppSecret', feishuAppSecret, TERM_APP_SECRET);
    } else if (isDingTalk) {
      requireField('dingTalkAppKey', dingTalkAppKey, TERM_APP_KEY);
      requireField('dingTalkAppSecret', dingTalkAppSecret, TERM_APP_SECRET);
    } else if (isWhatsApp) {
      requireField('whatsAppPhoneNumberId', whatsAppPhoneNumberId, TERM_PHONE_NUMBER_ID);
      requireField('whatsAppWABAId', whatsAppWABAId, TERM_WABA_ID);
      requireField('whatsAppAccessToken', whatsAppAccessToken, TERM_ACCESS_TOKEN);
      requireField('whatsAppAppSecret', whatsAppAppSecret, TERM_APP_SECRET);
      requireField('whatsAppVerifyToken', whatsAppVerifyToken, TERM_WEBHOOK_VERIFY_TOKEN);
      if (whatsAppRegistrationPin.trim() && !/^\d{6}$/.test(whatsAppRegistrationPin.trim())) {
        nextErrors.whatsAppRegistrationPin = t`${TERM_REGISTRATION_PIN} must be 6 digits.`;
      }
    } else {
      requireField('telegramBotToken', telegramBotToken, TERM_BOT_TOKEN);
    }

    return nextErrors;
  };

  const handleSubmit = () => {
    if (creating || !projectId) return;
    const nextErrors = validateForm();
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (isSlack) {
      void onRegisterSlackApp({
        app_id: slackAppId.trim(),
        client_id: slackClientId.trim(),
        client_secret: slackClientSecret.trim(),
        signing_secret: slackSigningSecret.trim(),
      });
      return;
    }
    if (isFeishu) {
      void onCreateFeishuBot({
        app_id: feishuAppId.trim(),
        app_secret: feishuAppSecret.trim(),
      });
      return;
    }
    if (isDingTalk) {
      void onCreateDingTalkBot({
        app_key: dingTalkAppKey.trim(),
        app_secret: dingTalkAppSecret.trim(),
      });
      return;
    }
    if (isWhatsApp) {
      void onCreateWhatsAppPhone({
        phone_number_id: whatsAppPhoneNumberId.trim(),
        waba_id: whatsAppWABAId.trim(),
        access_token: whatsAppAccessToken.trim(),
        app_secret: whatsAppAppSecret.trim(),
        webhook_verify_token: whatsAppVerifyToken.trim(),
        registration_pin: whatsAppRegistrationPin.trim(),
      });
      return;
    }
    void onCreateTelegramBot({ bot_token: telegramBotToken.trim() });
  };

  return (
    <div className='fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-6'>
      <div className='relative max-h-[calc(100vh-48px)] w-full max-w-[1280px] overflow-y-auto rounded-2xl bg-background-deck-overlay-modal-v2 shadow-2xl'>
        <button
          type='button'
          aria-label={t`Close`}
          className='absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black-clear-6-v2 text-black-clear-65-v2 transition-colors hover:bg-black-clear-10-v2'
          onClick={onClose}
         data-testid='saas-integrations-section-button-t-close-2'>
          <X size={18} />
        </button>
        <div className='mx-auto flex w-full max-w-[940px] flex-col gap-6 p-8'>
          <div className='flex items-center justify-between gap-3'>
            <div className='flex min-w-0 items-center gap-4'>
              <Icon className='h-12 w-12 flex-none' />
              <div className='flex min-w-0 flex-col'>
                <h3 className='text-[28px] font-semibold leading-9 text-black-clear-85-v2'>
                  {header.title}
                </h3>
                <p className='text-[16px] leading-6 text-black-clear-45-v2'>{header.description}</p>
              </div>
            </div>
          </div>

          <div className='rounded-[10px] border border-black-clear-10-v2 bg-background-feed-AI-background-v2 px-10 py-8'>
            <div className='flex flex-col items-end gap-6'>
              <div className='w-full max-w-[760px]'>
                {isSlack ? (
                  <SlackCloudSetupGuide
                    manifestJson={slackManifest}
                    manifestLoading={slackManifestLoading}
                    credentialInputs={
                      <>
                        <GuideField label={TERM_APP_ID} required error={formErrors.slackAppId} idPrefix='saas-slack-appid-'>
                          <Input
                            placeholder='A0...'
                            value={slackAppId}
                            onValueChange={(value: string) => {
                              setSlackAppId(value);
                              clearFormError('slackAppId');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.slackAppId)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_CLIENT_ID}
                          required
                          error={formErrors.slackClientId}
                          idPrefix='saas-slack-clientid-'
                        >
                          <Input
                            placeholder={TERM_CLIENT_ID}
                            value={slackClientId}
                            onValueChange={(value: string) => {
                              setSlackClientId(value);
                              clearFormError('slackClientId');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.slackClientId)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_CLIENT_SECRET}
                          required
                          error={formErrors.slackClientSecret}
                          idPrefix='saas-slack-clientsecret-'
                        >
                          <Input
                            placeholder={TERM_CLIENT_SECRET}
                            value={slackClientSecret}
                            onValueChange={(value: string) => {
                              setSlackClientSecret(value);
                              clearFormError('slackClientSecret');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.slackClientSecret)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_SIGNING_SECRET}
                          required
                          error={formErrors.slackSigningSecret}
                          idPrefix='saas-slack-signingsecret-'
                        >
                          <Input
                            placeholder={TERM_SIGNING_SECRET}
                            value={slackSigningSecret}
                            onValueChange={(value: string) => {
                              setSlackSigningSecret(value);
                              clearFormError('slackSigningSecret');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.slackSigningSecret)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                      </>
                    }
                  />
                ) : isFeishu ? (
                  <FeishuSetupGuide
                    includePostConnectSteps
                    webhookURL={feishuWebhookURL}
                    idPrefix='feishu-setup-saas-'
                    credentialInputs={
                      <>
                        <GuideField label={TERM_APP_ID} required error={formErrors.feishuAppId} idPrefix='saas-feishu-appid-'>
                          <Input
                            placeholder='cli_xxx...'
                            value={feishuAppId}
                            onValueChange={(value: string) => {
                              setFeishuAppId(value);
                              clearFormError('feishuAppId');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.feishuAppId)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_APP_SECRET}
                          required
                          error={formErrors.feishuAppSecret}
                          idPrefix='saas-feishu-appsecret-'
                        >
                          <Input
                            placeholder={TERM_APP_SECRET}
                            value={feishuAppSecret}
                            onValueChange={(value: string) => {
                              setFeishuAppSecret(value);
                              clearFormError('feishuAppSecret');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.feishuAppSecret)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                      </>
                    }
                  />
                ) : isDingTalk ? (
                  <DingTalkSetupGuide
                    webhookURL={dingTalkWebhookURL}
                    idPrefix='dingtalk-setup-saas-'
                    credentialInputs={
                      <>
                        <GuideField
                          label={TERM_APP_KEY}
                          required
                          error={formErrors.dingTalkAppKey}
                          idPrefix='saas-dingtalk-appkey-'
                        >
                          <Input
                            placeholder={TERM_CLIENT_ID_APPKEY}
                            value={dingTalkAppKey}
                            onValueChange={(value: string) => {
                              setDingTalkAppKey(value);
                              clearFormError('dingTalkAppKey');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.dingTalkAppKey)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_APP_SECRET}
                          required
                          error={formErrors.dingTalkAppSecret}
                          idPrefix='saas-dingtalk-appsecret-'
                        >
                          <Input
                            placeholder={TERM_CLIENT_SECRET_APPSECRET}
                            value={dingTalkAppSecret}
                            onValueChange={(value: string) => {
                              setDingTalkAppSecret(value);
                              clearFormError('dingTalkAppSecret');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.dingTalkAppSecret)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                      </>
                    }
                  />
                ) : isWhatsApp ? (
                  <WhatsAppSetupGuide
                    idPrefix='whatsapp-setup-saas-'
                    webhookURL={whatsAppPreparedWebhookURL || whatsAppWebhookURL}
                    verifyToken={whatsAppVerifyToken}
                    verifyTokenLoading={whatsAppWebhookSetupLoading}
                    verifyTokenError={whatsAppWebhookSetupError}
                    onRetryPrepareVerifyToken={prepareWhatsAppWebhookSetup}
                    credentialInputs={
                      <>
                        <GuideField
                          label={TERM_PHONE_NUMBER_ID}
                          required
                          error={formErrors.whatsAppPhoneNumberId}
                          idPrefix='saas-whatsapp-phonenumberid-'
                        >
                          <Input
                            placeholder={TERM_PHONE_NUMBER_ID}
                            value={whatsAppPhoneNumberId}
                            onValueChange={(value: string) => {
                              setWhatsAppPhoneNumberId(value);
                              clearFormError('whatsAppPhoneNumberId');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.whatsAppPhoneNumberId)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_WABA_ID}
                          required
                          error={formErrors.whatsAppWABAId}
                          idPrefix='saas-whatsapp-wabaid-'
                        >
                          <Input
                            placeholder={TERM_WABA_ID}
                            value={whatsAppWABAId}
                            onValueChange={(value: string) => {
                              setWhatsAppWABAId(value);
                              clearFormError('whatsAppWABAId');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.whatsAppWABAId)}
                            autoComplete='off'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_ACCESS_TOKEN}
                          required
                          error={formErrors.whatsAppAccessToken}
                          idPrefix='saas-whatsapp-accesstoken-'
                        >
                          <Input
                            placeholder={TERM_SYSTEM_USER_ACCESS_TOKEN}
                            value={whatsAppAccessToken}
                            onValueChange={(value: string) => {
                              setWhatsAppAccessToken(value);
                              clearFormError('whatsAppAccessToken');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.whatsAppAccessToken)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_APP_SECRET}
                          required
                          error={formErrors.whatsAppAppSecret}
                          idPrefix='saas-whatsapp-appsecret-'
                        >
                          <Input
                            placeholder={TERM_APP_SECRET}
                            value={whatsAppAppSecret}
                            onValueChange={(value: string) => {
                              setWhatsAppAppSecret(value);
                              clearFormError('whatsAppAppSecret');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.whatsAppAppSecret)}
                            type='password'
                            autoComplete='new-password'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                          />
                        </GuideField>
                        <GuideField
                          label={TERM_REGISTRATION_PIN}
                          error={formErrors.whatsAppRegistrationPin}
                          hint={t`Only required when the number is not registered to ${TERM_CLOUD_API} yet.`}
                          idPrefix='saas-whatsapp-registrationpin-'
                        >
                          <Input
                            placeholder={t`6 digits`}
                            value={whatsAppRegistrationPin}
                            onValueChange={(value: string) => {
                              setWhatsAppRegistrationPin(normalizeWhatsAppRegistrationPIN(value));
                              clearFormError('whatsAppRegistrationPin');
                            }}
                            isDisabled={creating}
                            isInvalid={Boolean(formErrors.whatsAppRegistrationPin)}
                            type='text'
                            inputMode='numeric'
                            maxLength={6}
                            autoComplete='one-time-code'
                            classNames={GUIDE_INPUT_CLASSNAMES}
                            endContent={
                              <button
                                type='button'
                                className='whitespace-nowrap rounded-[4px] px-1.5 py-[1px] text-[11px] font-medium leading-4 text-status-info-info-v2 transition-colors hover:bg-black-clear-6-v2 disabled:pointer-events-none disabled:opacity-45'
                                disabled={creating}
                                onClick={() => {
                                  setWhatsAppRegistrationPin(generateWhatsAppRegistrationPIN());
                                  clearFormError('whatsAppRegistrationPin');
                                }}
                               data-testid='saas-integrations-section-button-7'>
                                {t`Generate`}
                              </button>
                            }
                          />
                        </GuideField>
                      </>
                    }
                  />
                ) : (
                  <TelegramSetupGuide
                    idPrefix='telegram-setup-saas-'
                    tokenInput={
                      <GuideField
                        label={TERM_BOT_TOKEN}
                        required
                        error={formErrors.telegramBotToken}
                        idPrefix='saas-telegram-bottoken-'
                      >
                        <Input
                          placeholder='123456:ABC-DEF1234...'
                          value={telegramBotToken}
                          onValueChange={(value: string) => {
                            setTelegramBotToken(value);
                            clearFormError('telegramBotToken');
                          }}
                          isDisabled={creating}
                          isInvalid={Boolean(formErrors.telegramBotToken)}
                          classNames={GUIDE_INPUT_CLASSNAMES}
                        />
                      </GuideField>
                    }
                  />
                )}
                {projectId ? null : (
                  <p className='mt-3 pl-[26px] text-[12px] leading-[18px] text-danger'>
                    {t`Select a project before connecting this channel.`}
                  </p>
                )}
              </div>
              <div className='flex items-center justify-end gap-2'>
                <Button
                  variant='light'
                  size='sm'
                  onPress={onClose}
                  isDisabled={creating}
                  className={`${GUIDE_ACTION_BUTTON_CLASS} text-black-clear-65-v2`}
                >
                  {t`Cancel`}
                </Button>
                <Button
                  color='primary'
                  size='sm'
                  onPress={handleSubmit}
                  isLoading={creating}
                  isDisabled={creating || !projectId || (isWhatsApp && whatsAppWebhookSetupLoading)}
                  className={GUIDE_ACTION_BUTTON_CLASS}
                >
                  {t`Connect`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function useCloudIntegrationStatuses(enabledProviders: readonly ProviderId[]) {
  const { request, providerPath } = useSaasIntegrationApi();
  const [statuses, setStatuses] = useState<Record<ProviderId, ProviderStatus | null>>({
    slack: null,
    feishu: null,
    telegram: null,
    whatsapp: null,
    dingtalk: null,
  });
  const [statusLoading, setStatusLoading] = useState<Record<ProviderId, boolean>>({
    slack: true,
    feishu: true,
    telegram: true,
    whatsapp: true,
    dingtalk: true,
  });

  const fetchProviderStatus = useCallback(
    async (provider: ProviderId) => {
      if (!enabledProviders.includes(provider)) {
        setStatuses(previous => ({ ...previous, [provider]: null }));
        setStatusLoading(previous => ({ ...previous, [provider]: false }));
        return;
      }
      setStatusLoading(previous => ({ ...previous, [provider]: true }));
      try {
        if (provider === 'slack') {
          const response = await request<SlackAppBuilderStatus>(providerPath(provider, 'status'));
          setStatuses(previous => ({
            ...previous,
            [provider]: normalizeSlackStatus(response.data),
          }));
          // 顺带同步 sidebar 用的 cloudIntegrationStore（fire-and-forget，失败不影响设置页）。
        } else if (provider === 'feishu') {
          const response = await request<FeishuAppBuilderStatus>(providerPath(provider, 'status'));
          setStatuses(previous => ({
            ...previous,
            [provider]: normalizeFeishuStatus(response.data),
          }));
        } else if (provider === 'telegram') {
          const response = await request<TelegramAppBuilderStatus>(
            providerPath(provider, 'status'),
          );
          setStatuses(previous => ({
            ...previous,
            [provider]: normalizeTelegramStatus(response.data),
          }));
        } else if (provider === 'whatsapp') {
          const response = await request<WhatsAppAppBuilderStatus>(
            providerPath(provider, 'status'),
          );
          setStatuses(previous => ({
            ...previous,
            [provider]: normalizeWhatsAppStatus(response.data),
          }));
        } else if (provider === 'dingtalk') {
          const response = await request<DingTalkAppBuilderStatus>(
            providerPath(provider, 'status'),
          );
          setStatuses(previous => ({
            ...previous,
            [provider]: normalizeDingTalkStatus(response.data),
          }));
        }
      } catch {
        setStatuses(previous => ({ ...previous, [provider]: null }));
      } finally {
        setStatusLoading(previous => ({ ...previous, [provider]: false }));
      }
    },
    [enabledProviders, providerPath, request],
  );

  const refreshAll = useCallback(async () => {
    await Promise.all(enabledProviders.map(provider => fetchProviderStatus(provider)));
  }, [enabledProviders, fetchProviderStatus]);

  useEffect(() => {
    setStatuses(previous => {
      let next = previous;
      for (const provider of PROVIDERS) {
        if (enabledProviders.includes(provider.id)) continue;
        if (next[provider.id] === null) continue;
        next = { ...next, [provider.id]: null };
      }
      return next;
    });
    setStatusLoading(previous => {
      let next = previous;
      for (const provider of PROVIDERS) {
        if (enabledProviders.includes(provider.id)) continue;
        if (next[provider.id] === false) continue;
        next = { ...next, [provider.id]: false };
      }
      return next;
    });
  }, [enabledProviders]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // project 删除后 channel bindings 可能被 invalidate，监听刷新事件
  useEffect(() => {
    const handler = () => void refreshAll();
    appController.events.on('automations:refresh', handler);
    return () => {
      appController.events.off('automations:refresh', handler);
    };
  }, [refreshAll]);

  return {
    statuses,
    setStatuses,
    statusLoading,
    refreshAll,
    refreshProvider: fetchProviderStatus,
  };
}

export const SaasIntegrationsSection = observer(function SaasIntegrationsSection() {
  useLingui();
  const visibleProviders = PROVIDERS;
  const enabledProviderIds = useMemo(
    () => visibleProviders.map(provider => provider.id),
    [visibleProviders],
  );
  const { statuses, setStatuses, statusLoading, refreshAll, refreshProvider } =
    useCloudIntegrationStatuses(enabledProviderIds);
  const { request, baseUrl, publicBaseUrl } = useSaasIntegrationApi();
  const [selectProjectIntent, setSelectProjectIntent] = useState<{
    provider: (typeof PROVIDERS)[number];
    mode: 'connect' | 'switch';
  } | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [connectingChannel, setConnectingChannel] = useState<ProviderId | null>(null);
  const [switchingChannel, setSwitchingChannel] = useState<ProviderId | null>(null);
  const [removingChannel, setRemovingChannel] = useState<ProviderId | null>(null);
  const [setupProvider, setSetupProvider] = useState<Extract<
    ProviderId,
    'slack' | 'feishu' | 'telegram' | 'whatsapp' | 'dingtalk'
  > | null>(null);
  const [setupProjectId, setSetupProjectId] = useState<number | null>(null);
  const [creatingChannelBot, setCreatingChannelBot] = useState<ProviderId | null>(null);
  const [dingtalkDocsMCPDialogOpen, setDingtalkDocsMCPDialogOpen] = useState(false);
  const [importingDingTalkMCP, setImportingDingTalkMCP] = useState(false);
  const [configuredDingTalkMCPNames, setConfiguredDingTalkMCPNames] = useState<string[]>([]);
  const [whatsAppTestChatStatus, setWhatsAppTestChatStatus] = useState<ProviderStatus | null>(
    null,
  );
  const dingtalkDocsMCPConfigured = configuredDingTalkMCPNames.length > 0;

  const refreshDingTalkDocsMCPState = useCallback(async () => {
    try {
      const config = await loadMCPConfig();
      setConfiguredDingTalkMCPNames(
        getConfiguredDingTalkDocsMCPNames(
          (config.mcpServers ?? {}) as Record<string, DingTalkMCPServerConfig>,
        ),
      );
    } catch {
      setConfiguredDingTalkMCPNames([]);
    }
  }, []);

  useEffect(() => {
    void refreshDingTalkDocsMCPState();
    const dispose = ipcEvent.on('mcp:changed', () => {
      void refreshDingTalkDocsMCPState();
    });
    return () => dispose?.();
  }, [refreshDingTalkDocsMCPState]);

  const openChannelConnect = (provider: (typeof PROVIDERS)[number]) => {
    setSelectProjectIntent({ provider, mode: 'connect' });
    setSelectedProjectId(null);
  };

  const openChannelSwitch = (provider: (typeof PROVIDERS)[number]) => {
    const currentProjectId = statuses[provider.id]?.channel_project_id ?? null;
    setSelectProjectIntent({ provider, mode: 'switch' });
    setSelectedProjectId(currentProjectId);
  };

  const closeSelectProject = () => {
    setSelectProjectIntent(null);
  };

  const openWhatsAppTestChatDialog = (status: ProviderStatus | null | undefined) => {
    if (!status?.connected) return;
    setWhatsAppTestChatStatus(status);
  };

  const importDingTalkMCPServers = async (servers: Record<string, DingTalkMCPServerConfig>) => {
    const entries = Object.entries(servers);
    if (entries.length === 0) return;
    setImportingDingTalkMCP(true);
    try {
      const existingConfig = await loadMCPConfig();
      const nextMcpServers: Record<string, DingTalkMCPServerConfig> = {
        ...((existingConfig.mcpServers ?? {}) as Record<string, DingTalkMCPServerConfig>),
      };
      const nextConfig = {
        ...existingConfig,
        mcpServers: nextMcpServers,
      };

      for (const [name, config] of entries) {
        nextMcpServers[name] = {
          ...config,
          enabled: config.enabled !== false,
        };
      }

      await ipcService.file.writeVerdentFile('mcp.json', JSON.stringify(nextConfig, null, 2));
      setConfiguredDingTalkMCPNames(getConfiguredDingTalkDocsMCPNames(nextMcpServers));
      await Promise.allSettled(entries.map(([name]) => mcpCacheService.refreshServer(name)));

      setDingtalkDocsMCPDialogOpen(false);
      toastController.success({ title: t`DingTalk MCP added` });
    } catch (error) {
      toastController.error({ title: t`Failed to add DingTalk MCP`, error });
    } finally {
      setImportingDingTalkMCP(false);
    }
  };

  const connectChannel = async (provider: ProviderId, projectId: number | null) => {
    if (!projectId) return;
    setConnectingChannel(provider);
    try {
      // 所有 provider 统一走 ChannelSetupModal 引导用户在 IM 后台建 app 后填回字段。
      if (provider === 'slack') {
        setSetupProvider('slack');
        setSetupProjectId(projectId);
        closeSelectProject();
      } else if (provider === 'feishu') {
        setSetupProvider('feishu');
        setSetupProjectId(projectId);
        closeSelectProject();
      } else if (provider === 'telegram') {
        setSetupProvider('telegram');
        setSetupProjectId(projectId);
        closeSelectProject();
      } else if (provider === 'dingtalk') {
        setSetupProvider('dingtalk');
        setSetupProjectId(projectId);
        closeSelectProject();
      } else {
        setSetupProvider('whatsapp');
        setSetupProjectId(projectId);
        closeSelectProject();
      }
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setConnectingChannel(null);
    }
  };

  const switchChannelProject = async (provider: ProviderId, projectId: number | null) => {
    if (!projectId) return;
    const status = statuses[provider];
    if (status?.channel_project_id === projectId) {
      closeSelectProject();
      return;
    }
    // 这些 provider 都是 per-app/per-bot/per-phone 凭据，必须有 external_id 才知道改哪一条。
    if (!status?.external_id) {
      toastController.error({ title: t`Missing channel binding` });
      return;
    }
    setSwitchingChannel(provider);
    try {
      const externalIdSegment = encodeURIComponent(status?.external_id || '');
      const path =
        provider === 'slack'
          ? `/slack/app-builder/apps/${externalIdSegment}/channel-workspace`
          : provider === 'whatsapp'
            ? `/whatsapp/app-builder/phones/${externalIdSegment}/channel-workspace`
            : `/${provider}/app-builder/bots/${externalIdSegment}/channel-workspace`;
      await request(path, {
        method: 'PATCH',
        body: JSON.stringify({ project_id: projectId, workspace_id: '' }),
      });
      closeSelectProject();
      await refreshProvider(provider);
      toastController.success({ title: t`Project switched` });
    } catch (error) {
      toastController.error({ title: t`Failed to switch project`, error });
    } finally {
      setSwitchingChannel(null);
    }
  };

  const createAndRegisterSlackApp = async (formData: SlackManualBotFormData) => {
    if (!setupProjectId) return;
    setCreatingChannelBot('slack');
    try {
      // 第 1 步：把用户在 Slack 后台手动建好的 app 凭据落库，后端拼好 install URL 返回。
      // project_id 透传给 SetPendingChannelWorkspace，OAuth 完成时由 CompleteInstall
      // 自动填进 ChannelProjectID。
      const created = await request<SlackManagedAppSummary>('/slack/app-builder/apps/manual', {
        method: 'POST',
        body: JSON.stringify({
          app_id: formData.app_id,
          app_name: 'Verdent',
          client_id: formData.client_id,
          client_secret: formData.client_secret,
          signing_secret: formData.signing_secret,
          agent_type: 'manager',
          project_id: setupProjectId,
        }),
      });
      const installUrl = created.data?.install_url || created.data?.oauth_authorize_url;
      if (!installUrl) {
        throw new Error(t`Missing ${BRAND_SLACK} ${TERM_INSTALL_URL}`);
      }
      // 第 2 步：弹出 Slack OAuth 窗口，由用户在自己 workspace 完成授权。
      // ManagedOAuthCallback 完成后 postMessage 触发 handleSlackInstallMessage 自动刷新。
      const authWindow = window.open(installUrl, 'slack_install', 'width=720,height=800');
      if (!authWindow) {
        throw new Error(t`Failed to open ${BRAND_SLACK} authorization window`);
      }
      setSetupProvider(null);
      setSetupProjectId(null);
      toastController.success({ title: t`${BRAND_SLACK} authorization opened` });
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setCreatingChannelBot(null);
    }
  };

  const createAndBindFeishuBot = async (formData: FeishuBotFormData) => {
    if (!setupProjectId) return;
    setCreatingChannelBot('feishu');
    try {
      const created = await request<FeishuBot>('/feishu/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          bot_name: 'Lark bot',
          app_id: formData.app_id,
          app_secret: formData.app_secret,
          project_id: setupProjectId,
          skip_workspace_auto_create: true,
          // Channels 入口：标记为 channel 来源，后端会写 channel_binding 并 disconnect 上一任 channel bot
          source: 'channel',
        }),
      });
      const appId = created.data?.app_id;
      if (!appId) throw new Error(t`Missing ${BRAND_LARK} bot app id`);
      await request(`/feishu/app-builder/bots/${encodeURIComponent(appId)}/channel-workspace`, {
        method: 'PATCH',
        body: JSON.stringify({ project_id: setupProjectId }),
      });
      setSetupProvider(null);
      setSetupProjectId(null);
      await refreshProvider('feishu');
      toastController.success({ title: t`Channel connected` });
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setCreatingChannelBot(null);
    }
  };

  const createAndBindTelegramBot = async (formData: TelegramBotFormData) => {
    if (!setupProjectId) return;
    setCreatingChannelBot('telegram');
    try {
      const created = await request<TelegramBot>('/telegram/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          bot_token: formData.bot_token,
          project_id: setupProjectId,
          skip_workspace_auto_create: true,
          // Channels 入口：同 feishu 处理
          source: 'channel',
        }),
      });
      const botId = created.data?.bot_id;
      if (!botId) throw new Error(t`Missing ${BRAND_TELEGRAM} bot id`);
      await request(`/telegram/app-builder/bots/${encodeURIComponent(botId)}/channel-workspace`, {
        method: 'PATCH',
        body: JSON.stringify({ project_id: setupProjectId }),
      });
      setSetupProvider(null);
      setSetupProjectId(null);
      await refreshProvider('telegram');
      toastController.success({ title: t`Channel connected` });
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setCreatingChannelBot(null);
    }
  };

  const createAndBindDingTalkBot = async (formData: DingTalkBotFormData) => {
    if (!setupProjectId) return;
    setCreatingChannelBot('dingtalk');
    try {
      const created = await request<DingTalkBot>('/dingtalk/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          app_key: formData.app_key,
          app_secret: formData.app_secret,
          project_id: setupProjectId,
          skip_workspace_auto_create: true,
          source: 'channel',
        }),
      });
      const botId =
        created.data?.bot_id ||
        created.data?.app_key ||
        formData.app_key;
      if (!botId) throw new Error(t`Missing ${BRAND_DINGTALK} bot id`);
      await request(`/dingtalk/app-builder/bots/${encodeURIComponent(botId)}/channel-workspace`, {
        method: 'PATCH',
        body: JSON.stringify({ project_id: setupProjectId }),
      });
      setSetupProvider(null);
      setSetupProjectId(null);
      await refreshProvider('dingtalk');
      toastController.success({ title: t`Channel connected` });
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setCreatingChannelBot(null);
    }
  };

  const createAndBindWhatsAppPhone = async (formData: WhatsAppPhoneFormData) => {
    if (!setupProjectId) return;
    setCreatingChannelBot('whatsapp');
    try {
      const created = await request<WhatsAppPhone>('/whatsapp/app-builder/phones', {
        method: 'POST',
        body: JSON.stringify({
          phone_number_id: formData.phone_number_id,
          waba_id: formData.waba_id,
          access_token: formData.access_token,
          app_secret: formData.app_secret,
          webhook_verify_token: formData.webhook_verify_token,
          registration_pin: formData.registration_pin,
          project_id: setupProjectId,
          skip_workspace_auto_create: true,
          source: 'channel',
        }),
      });
      const phoneNumberId = created.data?.phone_number_id;
      if (!phoneNumberId) throw new Error(t`Missing ${BRAND_WHATSAPP} phone number id`);
      const createdPhone = created.data;
      await request(
        `/whatsapp/app-builder/phones/${encodeURIComponent(phoneNumberId)}/channel-workspace`,
        {
          method: 'PATCH',
          body: JSON.stringify({ project_id: setupProjectId }),
        },
      );
      setSetupProvider(null);
      setSetupProjectId(null);
      await refreshProvider('whatsapp');
      setWhatsAppTestChatStatus({
        connected: true,
        provider: 'whatsapp',
        external_id: phoneNumberId,
        external_name:
          createdPhone?.verified_name || createdPhone?.display_phone_number || phoneNumberId,
        display_phone_number: createdPhone?.display_phone_number,
        channel_project_id: setupProjectId,
        platform_type: createdPhone?.platform_type,
        is_registered: createdPhone?.is_registered,
      });
      toastController.success({ title: t`Channel connected` });
    } catch (error) {
      toastController.error({ title: t`Failed to connect channel`, error });
    } finally {
      setCreatingChannelBot(null);
    }
  };

  const removeChannel = async (provider: ProviderId) => {
    const status = statuses[provider];
    // 所有 provider 都需要 external_id 定位具体 bot/app/phone。
    if (!status?.external_id) {
      toastController.error({ title: t`Missing channel binding` });
      return;
    }
    setRemovingChannel(provider);
    try {
      if (provider === 'slack') {
        // 清空 ChannelProjectID/WorkspaceID 而不是真的把 app 删掉——保留 OAuth 安装态，
        // 用户后续想换 project 不用重新走 manifest 流程。如果用户真想彻底删 app，
        // 改去 Slack 后台删除 + 调 DELETE /slack/app-builder/apps/:appID。
        await request(
          `/slack/app-builder/apps/${encodeURIComponent(status?.external_id || '')}/channel-workspace`,
          {
            method: 'PATCH',
            body: JSON.stringify({ project_id: 0, workspace_id: '' }),
          },
        );
      } else if (provider === 'feishu') {
        await request(
          `/feishu/app-builder/bots/${encodeURIComponent(status?.external_id || '')}/channel-workspace`,
          {
            method: 'PATCH',
            body: JSON.stringify({ project_id: 0, workspace_id: '' }),
          },
        );
      } else if (provider === 'telegram') {
        await request(
          `/telegram/app-builder/bots/${encodeURIComponent(status?.external_id || '')}/channel-workspace`,
          {
            method: 'PATCH',
            body: JSON.stringify({ project_id: 0, workspace_id: '' }),
          },
        );
      } else if (provider === 'dingtalk') {
        await request(
          `/dingtalk/app-builder/bots/${encodeURIComponent(status?.external_id || '')}/channel-workspace`,
          {
            method: 'PATCH',
            body: JSON.stringify({ project_id: 0, workspace_id: '' }),
          },
        );
      } else {
        await request(
          `/whatsapp/app-builder/phones/${encodeURIComponent(status?.external_id || '')}/channel-workspace`,
          {
            method: 'PATCH',
            body: JSON.stringify({ project_id: 0, workspace_id: '' }),
          },
        );
      }
      await refreshProvider(provider);
      if (provider === 'whatsapp') {
        setWhatsAppTestChatStatus(null);
      }
      setStatuses(previous => {
        const prev = previous[provider];
        // 所有 provider 都按 external_id 匹配，避免在切换 bot 期间错误清空 UI 状态。
        const shouldReset = (prev?.external_id ?? null) === (status?.external_id ?? null);
        return {
          ...previous,
          [provider]: shouldReset
            ? {
                ...prev,
                connected: false,
                channel_project_id: 0,
                workspace_id: '',
                workspace_name: undefined,
                external_name: undefined,
                display_phone_number: undefined,
              }
            : prev,
        };
      });
      toastController.success({ title: t`Channel removed` });
    } catch (error) {
      toastController.error({ title: t`Failed to remove channel`, error });
    } finally {
      setRemovingChannel(null);
    }
  };

  useEffect(() => {
    const handleSlackInstallMessage = (event: MessageEvent) => {
      if (
        event.data?.type === 'slack_managed_app_install_success' ||
        event.data?.type === 'slack_oauth_success'
      ) {
        void refreshProvider('slack');
      }
      if (
        event.data?.type === 'slack_managed_app_install_error' ||
        event.data?.type === 'slack_oauth_error'
      ) {
        toastController.error({
          title: t`${BRAND_SLACK} authorization failed`,
          error: new Error(String(event.data?.error || t`unknown error`)),
        });
      }
    };
    window.addEventListener('message', handleSlackInstallMessage);
    return () => window.removeEventListener('message', handleSlackInstallMessage);
  }, [refreshProvider]);

  return (
    <div className='flex flex-col gap-5'>
      <div className='flex items-start justify-between gap-3 border-b border-border-clear-10-6-v2 pb-6'>
        <div className='flex flex-col gap-1'>
          <h2 className='channel-page-title text-[18px] font-semibold leading-7 text-black-clear-85-v2'>
            {t`Channels`}
          </h2>
          <p className='channel-page-subtitle text-[12px] leading-4 text-black-clear-45-v2'>
            {t`Manage messaging channel connections`}
          </p>
        </div>
      </div>

      <div className='channel-list flex flex-col gap-3'>
        {visibleProviders.map(provider => {
          const status = statuses[provider.id];
          const popoverOpen = selectProjectIntent?.provider.id === provider.id;
          const isConnectPopover = popoverOpen && selectProjectIntent?.mode === 'connect';
          const isSwitchPopover = popoverOpen && selectProjectIntent?.mode === 'switch';
          return (
            <div key={provider.id}>
              <ProviderRow
                provider={provider}
                status={status}
                loading={statusLoading[provider.id]}
                connecting={connectingChannel === provider.id}
                removing={removingChannel === provider.id}
                onConnect={() => openChannelConnect(provider)}
                onDisconnect={() => void removeChannel(provider.id)}
                onRowClick={
                  provider.id === 'whatsapp' && isConnected(status)
                    ? () => openWhatsAppTestChatDialog(status)
                    : undefined
                }
                connectContent={
                  connectingChannel === provider.id ? (
                    <ConnectButton loading onClick={() => {}} idPrefix={`saas-${provider.id}-connect-`} />
                  ) : provider.id === 'dingtalk' ? (
                    <div className='flex shrink-0 items-center gap-2'>
                      <DingTalkDocsMCPButton
                        configured={dingtalkDocsMCPConfigured}
                        onClick={() => setDingtalkDocsMCPDialogOpen(true)}
                        idPrefix={`saas-${provider.id}-dingtalk-mcp-`}
                      />
                      <SelectProjectPopover
                        isOpen={isConnectPopover}
                        mode='connect'
                        selectedProjectId={selectedProjectId}
                        onSelectedProjectIdChange={setSelectedProjectId}
                        onOpenChange={open => {
                          if (open) {
                            openChannelConnect(provider);
                          } else {
                            closeSelectProject();
                          }
                        }}
                        onContinue={() => void connectChannel(provider.id, selectedProjectId)}
                        idPrefix={`saas-${provider.id}-select-project-connect-`}
                      />
                    </div>
                  ) : (
                    <SelectProjectPopover
                      isOpen={isConnectPopover}
                      mode='connect'
                      selectedProjectId={selectedProjectId}
                      onSelectedProjectIdChange={setSelectedProjectId}
                      onOpenChange={open => {
                        if (open) {
                          openChannelConnect(provider);
                        } else {
                          closeSelectProject();
                        }
                      }}
                      onContinue={() => void connectChannel(provider.id, selectedProjectId)}
                      idPrefix={`saas-${provider.id}-select-project-connect-`}
                    />
                  )
                }
                switchContent={
                  <div className='flex shrink-0 items-center gap-2'>
                    {provider.id === 'dingtalk' ? (
                      <DingTalkDocsMCPButton
                        configured={dingtalkDocsMCPConfigured}
                        onClick={() => setDingtalkDocsMCPDialogOpen(true)}
                        idPrefix={`saas-${provider.id}-dingtalk-mcp-`}
                      />
                    ) : null}
                    <SelectProjectPopover
                      isOpen={isSwitchPopover}
                      mode='switch'
                      currentProjectId={status?.channel_project_id ?? null}
                      triggerLoading={switchingChannel === provider.id}
                      selectedProjectId={selectedProjectId}
                      onSelectedProjectIdChange={setSelectedProjectId}
                      onOpenChange={open => {
                        if (open) {
                          openChannelSwitch(provider);
                        } else {
                          closeSelectProject();
                        }
                      }}
                      onContinue={() => void switchChannelProject(provider.id, selectedProjectId)}
                      idPrefix={`saas-${provider.id}-select-project-switch-`}
                    />
                  </div>
                }
              />
            </div>
          );
        })}
      </div>
      {setupProvider ? (
        <ChannelSetupModal
          provider={setupProvider}
          projectId={setupProjectId}
          integrationBaseUrl={baseUrl}
          integrationPublicBaseUrl={publicBaseUrl}
          creating={creatingChannelBot === setupProvider}
          onClose={() => {
            setSetupProvider(null);
            setSetupProjectId(null);
          }}
          onCreateFeishuBot={createAndBindFeishuBot}
          onCreateDingTalkBot={createAndBindDingTalkBot}
          onCreateTelegramBot={createAndBindTelegramBot}
          onCreateWhatsAppPhone={createAndBindWhatsAppPhone}
          onRegisterSlackApp={createAndRegisterSlackApp}
        />
      ) : null}
      {dingtalkDocsMCPDialogOpen ? (
        <DingTalkDocsMCPDialog
          importing={importingDingTalkMCP}
          onClose={() => {
            if (!importingDingTalkMCP) setDingtalkDocsMCPDialogOpen(false);
          }}
          onImport={importDingTalkMCPServers}
        />
      ) : null}
      {whatsAppTestChatStatus ? (
        <WhatsAppTestChatDialog
          status={whatsAppTestChatStatus}
          onClose={() => setWhatsAppTestChatStatus(null)}
        />
      ) : null}
    </div>
  );
});
