import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  Button,
  ButtonGroup,
  Checkbox,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
} from '@verdent/design';
import { Input, Select, SelectItem, Textarea } from '@verdent/design/v2';
import type { AgentModel, ProjectWithWorkspacesData } from '@verdent/main/types';
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Folder,
  Globe,
  MessageSquare,
  Plus,
  Search,
  SquarePlus,
  Trash2,
} from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import { MemoizedMarkdown } from '@/components/ChatMessage/components/MessageList/assistant-message/StreamingMarkdown';
import { createMarkdownComponents } from '@/components/MarkdownComponents';
import { toastController } from '@/components/Toast';
import {
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
  WhatsappColorIcon,
} from '../../generated/icons';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import { buildAgentFactoryHeaders } from '../../services/agentFactoryAccess';
import { ipcService } from '../../services/IPCService';
import {
  resolveIntegrationBaseUrl,
  resolveIntegrationPublicBaseUrl,
} from '../../utils/integrationBaseUrl';
import { useAgentFactoryNav } from '../AgentFactory/AgentFactoryLayout';
import { HTTPAPIPlayground } from '../AgentFactory/panels/HTTPAPIPlayground';
import { appViewModel } from '../AppViewModel';
import { DingTalkColorIcon } from '../common/DingTalkColorIcon';
import { AgentScheduleSection } from './AgentScheduleSection';
import { DingTalkSetupGuide } from './DingTalkSetupGuide';
import type { FeishuBot } from './FeishuBotCard';
import { FeishuSetupGuide } from './FeishuSetupGuide';
import { openProjectTaskFromSettings, type PluginTryInChatWorkbenchModel } from './pluginTryInChat';
import { SlackTokenSetupCard, type SlackTokenSetupStatus } from './SlackTokenSetupCard';
import type { TelegramBot } from './TelegramBotCard';
import { TelegramSetupGuide } from './TelegramSetupGuide';
import { WhatsAppSetupGuide } from './WhatsAppSetupGuide';

interface Agent {
  id: number;
  name: string;
  description: string;
  persona: string;
  system_prompt_mode?: SystemPromptMode;
  avatar_url: string;
  agent_type: string;
  project_id: number;
  workspace_id: string;
  model_key?: string;
  skills: string;
  long_running: boolean;
  status: string;
  create_time: number;
  update_time: number;
  template_id?: string;
}

interface AgentDetail extends Agent {
  knowledge_sources: KnowledgeSource[];
  knowledge_bases?: KnowledgeBaseBinding[];
  publish_channels: PublishChannel[];
}

type AgentSessionTarget = Pick<
  Agent,
  'id' | 'name' | 'avatar_url' | 'project_id' | 'workspace_id' | 'model_key'
>;

interface FeishuBotFormData {
  bot_name: string;
  app_id: string;
  app_secret: string;
  verification_token: string;
  encrypt_key: string;
}

interface TelegramBotFormData {
  bot_token: string;
}

interface DingTalkBotFormData {
  app_key: string;
  app_secret: string;
}

interface DingTalkBot {
  bot_id?: string;
  bot_name?: string;
  app_key?: string;
}

interface WhatsAppPhoneFormData {
  phone_number_id: string;
  waba_id?: string;
  access_token: string;
  app_secret: string;
  webhook_verify_token: string;
  registration_pin?: string;
}

interface WhatsAppPhone {
  phone_number_id: string;
  display_phone_number?: string;
  verified_name?: string;
}

interface WhatsAppWebhookSetup {
  webhook_url: string;
  webhook_verify_token: string;
  expires_at?: number;
}

interface KnowledgeSource {
  id: number;
  agent_id: number;
  type: string;
  title: string;
  content: string;
  file_url: string;
  link_url: string;
  notion_id: string;
  notion_type: string;
  enabled: boolean;
}

interface KnowledgeBaseBinding {
  project_id: number;
  knowledge_project_id?: number;
  mount_name?: string;
  enabled?: boolean;
}

interface PublishChannel {
  id: number;
  agent_id: number;
  platform: string;
  status: string;
  external_ref_id: string;
  external_name: string;
  is_default?: boolean;
  published_at: number;
}

interface AgentWebChatPublish {
  id: number;
  agent_id: number;
  publish_key_prefix: string;
  publish_key?: string;
  status: string;
  allowed_origins: string[];
  theme_config?: Record<string, unknown>;
  welcome_message?: string;
  rate_limit_per_minute: number;
  last_used_at: number;
  published_at: number;
}

interface SkillInfo {
  name: string;
  description?: string;
}

interface AgentTemplate {
  id: string;
  name: string;
  description: string;
  summary: string;
  default_agent_type: string;
  default_description: string;
  default_persona: string;
  default_skills: string[];
  default_long_running: boolean;
  recommended_capabilities: string[];
  recommended_triggers: string[];
}

interface AgentFactoryGeneratedConfig {
  name?: string;
  description?: string;
  agent_type?: string;
  model_key?: string;
  persona?: string;
  system_prompt_mode?: SystemPromptMode;
  skills?: string[];
  long_running?: boolean;
  ready_to_generate?: boolean;
  assistant_message?: string;
  recommended_capabilities?: string[];
  recommended_triggers?: string[];
  follow_up_questions?: string[];
  missing_capabilities?: string[];
}

interface AgentFactoryDraftMessage {
  role: 'user' | 'assistant';
  content: string;
}

type SaveState = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';
type SystemPromptMode = 'replace' | 'append';

interface ApiResponse<T> {
  data?: T;
}

interface SlackManagedAppSummary {
  app_id: string;
  app_name: string;
  install_url?: string;
  manage_url?: string;
  installed?: boolean;
  installed_team_name?: string;
  workspace_id?: string;
  workspace_name?: string;
  update_time?: number;
}

interface SlackAppBuilderStatus extends SlackTokenSetupStatus {
  apps?: SlackManagedAppSummary[];
}

interface APIKeyRecord {
  id: number;
  name: string;
  key_prefix: string;
  purpose: string;
  status: string;
  last_used_at: number;
  expires_at: number;
  create_time: number;
}

interface CreatedAPIKeyRecord extends APIKeyRecord {
  api_key: string;
}

const SRE_TEMPLATE_ID = 'sre-incident-investigator';
const PERFORMANCE_PRESET_ID = 'performance';
const FALLBACK_AGENT_FACTORY_MODEL_KEY = 'claude-opus-4-6';
const DEFAULT_SYSTEM_PROMPT_MODE: SystemPromptMode = 'replace';

const isHttpApiPlatform = (platform: string) => platform === 'http_api';
const isLarkPlatform = (platform: string) => platform === 'lark' || platform === 'feishu';
const isDingTalkPlatform = (platform: string) => platform === 'dingtalk';
const isWhatsAppPlatform = (platform: string) => platform === 'whatsapp';
type PublishTarget = 'slack' | 'lark' | 'telegram' | 'dingtalk' | 'whatsapp' | 'http_api' | 'web_chat';

function normalizeSystemPromptMode(value: unknown): SystemPromptMode {
  return value === 'append' ? 'append' : DEFAULT_SYSTEM_PROMPT_MODE;
}

function parseWebChatOrigins(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map(origin => origin.trim())
    .filter(Boolean);
}

function buildWebChatEmbedCode(params: {
  sdkUrl: string;
  publishKey: string;
  agentName: string;
}) {
  return `<div id="verdent-chat"></div>
<script src="${params.sdkUrl}"></script>
<script>
  VerdentChat.mount({
    publishKey: "${params.publishKey}",
    container: "#verdent-chat",
    title: "${params.agentName.split('"').join('\\"')}"
  });
</script>`;
}

function isAgentFactorySelectableModel(model: AgentModel): boolean {
  return model.enabled !== false && model.source !== 'cli' && model.isEcoModel !== true;
}

function resolveDefaultAgentFactoryModelKey(models: AgentModel[]): string {
  const performanceAgentModel = appController.presetModel.findPreset(PERFORMANCE_PRESET_ID)?.agentModel;
  if (performanceAgentModel && models.some(model => model.key === performanceAgentModel)) {
    return performanceAgentModel;
  }
  return models.find(model => model.key === FALLBACK_AGENT_FACTORY_MODEL_KEY)?.key ?? models[0]?.key ?? '';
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

function SystemPromptModeToggle({
  value,
  onChange,
}: {
  value: SystemPromptMode;
  onChange: (value: SystemPromptMode) => void;
}) {
  return (
    <ButtonGroup size='sm' variant='flat'>
      <Button
        onPress={() => onChange('replace')}
        className={value === 'replace' ? 'bg-clear-900 text-clear-reverse-900' : 'bg-clear-300'}
      >
        <Trans>Replace</Trans>
      </Button>
      <Button
        onPress={() => onChange('append')}
        className={value === 'append' ? 'bg-clear-900 text-clear-reverse-900' : 'bg-clear-300'}
      >
        <Trans>Append</Trans>
      </Button>
    </ButtonGroup>
  );
}

function AgentFactoryModelSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ key: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      label={t`Model`}
      size={32}
      selectedKeys={value ? [value] : []}
      onSelectionChange={keys => {
        const selected = Array.from(keys)[0] as string | undefined;
        onChange(selected || '');
      }}
    >
      {options.map(model => (
        <SelectItem key={model.key}>{model.label}</SelectItem>
      ))}
    </Select>
  );
}

function createKnowledgeSourceDraft(params: {
  type: 'text' | 'link';
  title: string;
  content: string;
  linkUrl: string;
  agentId?: number | null;
}): KnowledgeSource {
  return {
    id: -Math.floor(Date.now() + Math.random() * 1000),
    agent_id: params.agentId ?? 0,
    type: params.type,
    title: params.title.trim() || (params.type === 'link' ? params.linkUrl : 'Untitled'),
    content: params.type === 'text' ? params.content : '',
    file_url: '',
    link_url: params.type === 'link' ? params.linkUrl : '',
    notion_id: '',
    notion_type: '',
    enabled: true,
  };
}

function serializeKnowledgeSources(sources: KnowledgeSource[]) {
  return sources.map(source => ({
    type: source.type,
    title: source.title,
    content: source.content,
    file_url: source.file_url,
    link_url: source.link_url,
    notion_id: source.notion_id,
    notion_type: source.notion_type,
  }));
}

function isKnowledgeBaseProject(project: ProjectWithWorkspacesData): boolean {
  return project.settings?.projectKind === 'knowledge_base';
}

function serializeKnowledgeBaseBindings(projectIds: number[]) {
  return projectIds.map(projectId => ({ project_id: projectId }));
}

function parseSkills(skillsStr: string): string[] {
  if (!skillsStr) return [];
  try {
    const parsed = JSON.parse(skillsStr);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return skillsStr
      .split(',')
      .map(skill => skill.trim())
      .filter(Boolean);
  }
}

function normalizeSkillList(skills: string[] | null | undefined) {
  return Array.from(new Set((skills || []).map(skill => skill.trim()).filter(Boolean)));
}

function filterSkillsByAvailability(
  skills: string[] | null | undefined,
  availableSkills: Array<{ name: string }>,
) {
  const availableSkillNames = new Set(availableSkills.map(skill => skill.name).filter(Boolean));
  if (availableSkillNames.size === 0) return [];
  return normalizeSkillList(skills).filter(skill => availableSkillNames.has(skill));
}

function buildDraftMessage(config: AgentFactoryGeneratedConfig) {
  const parts = [
    config.assistant_message ||
      (config.ready_to_generate === false
        ? t`I need a bit more detail before creating the config. Please answer the questions below.`
        : t`I created an initial draft config on the right. You can keep chatting to refine it.`),
  ];
  if (config.follow_up_questions?.length) {
    parts.push(
      `${t`Follow-up questions`}:\n${config.follow_up_questions.map(question => `- ${question}`).join('\n')}`,
    );
  }
  if (config.missing_capabilities?.length) {
    parts.push(
      `${t`Missing capabilities`}:\n${config.missing_capabilities.map(capability => `- ${capability}`).join('\n')}`,
    );
  }
  return parts.join('\n\n');
}

function getSaveStateLabel(state: SaveState) {
  switch (state) {
    case 'unsaved':
      return t`Unsaved`;
    case 'saving':
      return t`Saving…`;
    case 'saved':
      return t`Saved`;
    case 'error':
      return t`Save failed`;
    default:
      return t`Not saved`;
  }
}

function useAgentFactoryApi() {
  const baseUrl = resolveIntegrationBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );

  const getHeaders = useCallback(async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    return buildAgentFactoryHeaders(baseUrl, appController.user.currentContext, headers);
  }, [baseUrl]);

  const api = useCallback(
    async <T,>(path: string, options?: RequestInit): Promise<ApiResponse<T> | null> => {
      const headers = await getHeaders();
      const response = await fetch(`${baseUrl}/agent-factory${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          ...headers,
          ...(options?.headers as Record<string, string> | undefined),
        },
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`API ${response.status}: ${text}`);
      }

      if (response.status === 204) {
        return null;
      }

      return response.json() as Promise<ApiResponse<T>>;
    },
    [baseUrl, getHeaders],
  );

  return { api, baseUrl, getHeaders };
}

function useIntegrationApi() {
  const baseUrl = resolveIntegrationBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );

  const getHeaders = useCallback(async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    return buildAgentFactoryHeaders(baseUrl, appController.user.currentContext, headers);
  }, [baseUrl]);

  const request = useCallback(
    async <T,>(path: string, options?: RequestInit): Promise<ApiResponse<T> | null> => {
      const headers = await getHeaders();
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          ...headers,
          ...(options?.headers as Record<string, string> | undefined),
        },
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`API ${response.status}: ${text}`);
      }

      if (response.status === 204) {
        return null;
      }

      return response.json() as Promise<ApiResponse<T>>;
    },
    [baseUrl, getHeaders],
  );

  return { request };
}

function formatTimestamp(seconds: number) {
  if (!seconds) return 'Never';
  return new Date(seconds * 1000).toLocaleString();
}

function AgentFactoryAPIKeysSection() {
  const { request } = useIntegrationApi();
  const [apiKeys, setApiKeys] = useState<APIKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<CreatedAPIKeyRecord | null>(null);

  const loadAPIKeys = useCallback(async () => {
    try {
      setLoading(true);
      const json = await request<APIKeyRecord[]>('/api/v1/api-keys');
      setApiKeys((json?.data || []) as APIKeyRecord[]);
    } catch (error) {
      toastController.error({ title: t`Failed to load API keys`, error });
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void loadAPIKeys();
  }, [loadAPIKeys]);

  const handleCreateAPIKey = async () => {
    const name = newKeyName.trim();
    if (!name) {
      toastController.error({ title: t`API key name is required` });
      return;
    }

    try {
      setCreating(true);
      const json = await request<CreatedAPIKeyRecord>('/api/v1/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name, purpose: 'agent_factory' }),
      });
      const key = json?.data;
      if (!key?.api_key) {
        throw new Error('API key response missing');
      }
      setCreatedKey(key);
      setNewKeyName('');
      await loadAPIKeys();
      toastController.success({ title: t`API key created` });
    } catch (error) {
      toastController.error({ title: t`Failed to create API key`, error });
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeAPIKey = async (key: APIKeyRecord) => {
    if (!window.confirm(t`Revoke this API key? This action cannot be undone.`)) return;

    try {
      await request(`/api/v1/api-keys/${key.id}`, { method: 'DELETE' });
      await loadAPIKeys();
      toastController.success({ title: t`API key revoked` });
    } catch (error) {
      toastController.error({ title: t`Failed to revoke API key`, error });
    }
  };

  const handleCopyKey = (value: string) => {
    navigator.clipboard.writeText(value).then(
      () => toastController.success({ title: t`Copied` }),
      error => toastController.error({ title: t`Failed to copy`, error }),
    );
  };

  return (
    <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-http-api-keys-create'>
      <div className='flex items-start justify-between gap-4'>
        <div>
          <h3 className='text-sm font-semibold text-foreground'>
            <Trans>HTTP API keys</Trans>
          </h3>
          <p className='text-xs text-default-500 mt-1'>
            <Trans>Create API keys for external services to call your Agent Factory agents.</Trans>
          </p>
        </div>
      </div>

      <div className='flex gap-2'>
        <Input
          value={newKeyName}
          onValueChange={setNewKeyName}
          placeholder={t`Key name, e.g. Linear integration`}
          onKeyDown={event => {
            if (event.key === 'Enter' && !creating) {
              event.preventDefault();
              void handleCreateAPIKey();
            }
          }}
        />
        <Button
          size='sm'
          color='primary'
          isLoading={creating}
          onPress={() => void handleCreateAPIKey()}
          startContent={<Plus className='w-3.5 h-3.5' />}
        >
          <Trans>Create key</Trans>
        </Button>
      </div>

      {loading ? (
        <div className='flex justify-center py-4'>
          <Spinner size='sm' />
        </div>
      ) : apiKeys.length === 0 ? (
        <div className='rounded-lg border border-dashed border-default-300 p-4 text-xs text-default-400'>
          <Trans>No API keys yet.</Trans>
        </div>
      ) : (
        <div className='flex flex-col gap-2'>
          {apiKeys.map(key => (
            <div
              key={key.id}
              className='flex items-center gap-3 p-3 rounded-lg border border-default-200'
            >
              <div className='flex-1 min-w-0'>
                <div className='flex items-center gap-2'>
                  <span className='text-sm font-medium truncate'>{key.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      key.status === 'active'
                        ? 'bg-success-100 text-success-700'
                        : 'bg-default-100 text-default-500'
                    }`}
                  >
                    {key.status}
                  </span>
                </div>
                <div className='text-xs text-default-400 mt-1 font-mono'>{key.key_prefix}...</div>
                <div className='text-[11px] text-default-400 mt-1'>
                  <Trans>Last used</Trans>: {formatTimestamp(key.last_used_at)}
                </div>
              </div>
              {key.status === 'active' && (
                <Button
                  isIconOnly
                  size='sm'
                  variant='light'
                  color='danger'
                  onPress={() => void handleRevokeAPIKey(key)}
                >
                  <Trash2 className='w-3.5 h-3.5' />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={!!createdKey} onClose={() => setCreatedKey(null)}>
        <ModalContent className='max-w-[560px]'>
          <ModalHeader>
            <Trans>API key created</Trans>
          </ModalHeader>
          <ModalBody>
            <div className='flex flex-col gap-3'>
              <p className='text-sm text-default-500'>
                <Trans>This key is only shown once. Copy it now and store it securely.</Trans>
              </p>
              <div className='flex items-center gap-2 p-3 rounded-lg bg-default-100 border border-default-200'>
                <code className='flex-1 text-xs font-mono break-all'>{createdKey?.api_key}</code>
                <Button
                  isIconOnly
                  size='sm'
                  variant='flat'
                  onPress={() => createdKey?.api_key && handleCopyKey(createdKey.api_key)}
                >
                  <Copy className='w-3.5 h-3.5' />
                </Button>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button color='primary' onPress={() => setCreatedKey(null)}>
              <Trans>Done</Trans>
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </section>
  );
}

interface PublishSectionProps {
  agentId: number;
  agentName: string;
  agentType: string;
  projectId: number;
  workspaceId: string;
  api: <T>(path: string, options?: RequestInit) => Promise<ApiResponse<T> | null>;
  publishChannels: PublishChannel[];
  onChannelsUpdate: (channels: PublishChannel[]) => void;
}

function SlackPublishSection({
  agentId,
  agentName,
  agentType,
  projectId,
  workspaceId,
  api,
  publishChannels,
  onChannelsUpdate,
}: PublishSectionProps) {
  const [publishingTarget, setPublishingTarget] = useState<PublishTarget | null>(null);
  const [unpublishingId, setUnpublishingId] = useState<number | null>(null);
  const [settingDefaultId, setSettingDefaultId] = useState<number | null>(null);
  const [selectedPublishTarget, setSelectedPublishTarget] = useState<PublishTarget>('slack');
  // Slack
  const [slackAppName, setSlackAppName] = useState('');
  const [slackTokenForm, setSlackTokenForm] = useState({ accessToken: '', refreshToken: '' });
  const [savingSlackToken, setSavingSlackToken] = useState(false);
  const [slackTokenConfigured, setSlackTokenConfigured] = useState<boolean | null>(null);
  const [installUrl, setInstallUrl] = useState('');
  // Lark
  const [larkBotName, setLarkBotName] = useState('');
  const [savingLarkBot, setSavingLarkBot] = useState(false);
  const [larkFormData, setLarkFormData] = useState<FeishuBotFormData>({
    bot_name: '',
    app_id: '',
    app_secret: '',
    verification_token: '',
    encrypt_key: '',
  });
  // Telegram
  const [savingTelegramBot, setSavingTelegramBot] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  // DingTalk
  const [savingDingTalkBot, setSavingDingTalkBot] = useState(false);
  const [dingTalkFormData, setDingTalkFormData] = useState<DingTalkBotFormData>({
    app_key: '',
    app_secret: '',
  });
  // WhatsApp
  const [savingWhatsAppPhone, setSavingWhatsAppPhone] = useState(false);
  const [whatsAppFormData, setWhatsAppFormData] = useState<WhatsAppPhoneFormData>({
    phone_number_id: '',
    waba_id: '',
    access_token: '',
    app_secret: '',
    webhook_verify_token: '',
    registration_pin: '',
  });
  const [whatsAppPreparedWebhookURL, setWhatsAppPreparedWebhookURL] = useState('');
  const [whatsAppWebhookSetupLoading, setWhatsAppWebhookSetupLoading] = useState(false);
  const [whatsAppWebhookSetupError, setWhatsAppWebhookSetupError] = useState('');
  // Slack token delete
  const [deletingSlackToken, setDeletingSlackToken] = useState(false);
  // Duplicate name error
  const [duplicateNameError, setDuplicateNameError] = useState<string | null>(null);
  const [webChatPublish, setWebChatPublish] = useState<AgentWebChatPublish | null>(null);
  const [webChatPublishKey, setWebChatPublishKey] = useState('');
  const [webChatOriginsText, setWebChatOriginsText] = useState('');
  const [webChatWelcomeMessage, setWebChatWelcomeMessage] = useState('');
  const [webChatRateLimit, setWebChatRateLimit] = useState('60');
  const [webChatLoading, setWebChatLoading] = useState(false);
  const [webChatSaving, setWebChatSaving] = useState(false);

  const baseUrl = resolveIntegrationBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );
  const publicBaseUrl = resolveIntegrationPublicBaseUrl(
    appController.settings?.internal?.stage,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
  );
  const httpApiEndpoint = `${baseUrl}/api/v1/agent-runs`;
  const httpApiGetEndpoint = `${baseUrl}/api/v1/agent-runs/{runID}`;
  const webChatSDKUrl = `${publicBaseUrl}/agent-chat-sdk/v1/index.js`;
  const webChatEmbedCode = webChatPublishKey
    ? buildWebChatEmbedCode({
        sdkUrl: webChatSDKUrl,
        publishKey: webChatPublishKey,
        agentName,
      })
    : '';
  const trimmedLarkAppId = larkFormData.app_id.trim();
  const larkWebhookURL = trimmedLarkAppId
    ? `${baseUrl}/feishu/bots/${encodeURIComponent(trimmedLarkAppId)}/webhook`
    : '';
  const trimmedDingTalkAppKey = dingTalkFormData.app_key.trim();
  const dingTalkWebhookURL = trimmedDingTalkAppKey
    ? `${publicBaseUrl}/dingtalk/bots/${encodeURIComponent(trimmedDingTalkAppKey)}/webhook`
    : '';
  const whatsAppWebhookURL = whatsAppPreparedWebhookURL || `${publicBaseUrl}/whatsapp/webhook`;
  const httpApiCurlExample = `curl -X POST '${httpApiEndpoint}' \\
  -H 'Authorization: Bearer <YOUR_API_KEY>' \\
  -H 'Content-Type: application/json' \\
  -d '{"agent_id":${agentId},"message":"Investigate the latest incident","response_mode":"blocking"}'`;
  const httpApiGetCurlExample = `curl -X GET '${baseUrl}/api/v1/agent-runs/<RUN_ID>' \\
  -H 'Authorization: Bearer <YOUR_API_KEY>'`;

  const handleCopyText = (value: string) => {
    navigator.clipboard.writeText(value).then(
      () => toastController.success({ title: t`Copied` }),
      error => toastController.error({ title: t`Failed to copy`, error }),
    );
  };

  const getHeaders = useCallback(async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    return buildAgentFactoryHeaders(baseUrl, appController.user.currentContext, headers);
  }, [baseUrl]);

  const integrationRequest = useCallback(
    async <T,>(path: string, options?: RequestInit): Promise<T> => {
      const headers = await getHeaders();
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers: {
          ...headers,
          ...(options?.headers as Record<string, string> | undefined),
        },
        credentials: 'include',
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(text || `API ${response.status}`);
      }
      const json = await response.json();
      return (json.data || json) as T;
    },
    [baseUrl, getHeaders],
  );

  const applyWebChatPublishState = useCallback((publish: AgentWebChatPublish | null) => {
    setWebChatPublish(publish);
    setWebChatPublishKey(publish?.publish_key || '');
    setWebChatOriginsText((publish?.allowed_origins || []).join('\n'));
    setWebChatWelcomeMessage(publish?.welcome_message || '');
    setWebChatRateLimit(String(publish?.rate_limit_per_minute || 60));
  }, []);

  const loadWebChatPublish = useCallback(async () => {
    try {
      setWebChatLoading(true);
      const json = await api<AgentWebChatPublish>(`/agents/${agentId}/web-chat-publish`);
      applyWebChatPublishState(json?.data || null);
    } catch (error) {
      applyWebChatPublishState(null);
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes('404')) {
        toastController.error({ title: t`Failed to load Web Chat SDK publish`, error });
      }
    } finally {
      setWebChatLoading(false);
    }
  }, [agentId, api, applyWebChatPublishState]);

  // Derived: per-platform published channel
  const slackChannel = publishChannels.find(ch => ch.platform === 'slack');
  const larkChannel = publishChannels.find(ch => isLarkPlatform(ch.platform));
  const telegramChannel = publishChannels.find(ch => ch.platform === 'telegram');
  const dingTalkChannel = publishChannels.find(ch => isDingTalkPlatform(ch.platform));
  const whatsAppChannel = publishChannels.find(ch => isWhatsAppPlatform(ch.platform));
  const httpApiChannel = publishChannels.find(ch => isHttpApiPlatform(ch.platform));

  const prepareWhatsAppWebhookSetup = useCallback(() => {
    let cancelled = false;
    setWhatsAppWebhookSetupLoading(true);
    setWhatsAppWebhookSetupError('');
    void integrationRequest<WhatsAppWebhookSetup>('/whatsapp/app-builder/webhook-token', {
      method: 'POST',
      body: JSON.stringify({ source: 'app_factory' }),
    })
      .then(payload => {
        if (cancelled) return;
        const token = payload.webhook_verify_token;
        setWhatsAppPreparedWebhookURL(payload.webhook_url || `${publicBaseUrl}/whatsapp/webhook`);
        setWhatsAppFormData(prev => ({
          ...prev,
          webhook_verify_token: token || prev.webhook_verify_token,
        }));
        if (!token) {
          setWhatsAppWebhookSetupError(t`Verify token was not returned. Please retry.`);
        }
      })
      .catch(error => {
        if (cancelled) return;
        setWhatsAppPreparedWebhookURL('');
        setWhatsAppWebhookSetupError(t`Failed to prepare verify token. Please retry.`);
        toastController.error({ title: t`Failed to prepare WhatsApp webhook token`, error });
      })
      .finally(() => {
        if (!cancelled) setWhatsAppWebhookSetupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [integrationRequest, publicBaseUrl]);

  useEffect(() => {
    if (selectedPublishTarget !== 'whatsapp' || whatsAppChannel) return;
    if (whatsAppFormData.webhook_verify_token.trim()) return;
    return prepareWhatsAppWebhookSetup();
  }, [
    prepareWhatsAppWebhookSetup,
    selectedPublishTarget,
    whatsAppChannel,
    whatsAppFormData.webhook_verify_token,
  ]);

  // Check Slack token configured status on mount
  const loadSlackTokenStatus = useCallback(async () => {
    try {
      const data = await integrationRequest<SlackAppBuilderStatus>('/slack/app-builder/status');
      setSlackTokenConfigured(!!data.configured);
    } catch {
      setSlackTokenConfigured(false);
    }
  }, [integrationRequest]);

  useEffect(() => {
    void loadSlackTokenStatus();
  }, [loadSlackTokenStatus]);

  useEffect(() => {
    if (selectedPublishTarget === 'web_chat') {
      void loadWebChatPublish();
    }
  }, [loadWebChatPublish, selectedPublishTarget]);

  // --- Handlers ---

  const handleCreateWebChatPublish = async () => {
    const allowedOrigins = parseWebChatOrigins(webChatOriginsText);
    if (allowedOrigins.length === 0) {
      toastController.error({ title: t`Add at least one allowed origin.` });
      return;
    }
    try {
      setWebChatSaving(true);
      const json = await api<AgentWebChatPublish>(`/agents/${agentId}/web-chat-publish`, {
        method: 'POST',
        body: JSON.stringify({
          allowed_origins: allowedOrigins,
          welcome_message: webChatWelcomeMessage.trim(),
          rate_limit_per_minute: Number(webChatRateLimit) || 60,
        }),
      });
      applyWebChatPublishState(json?.data || null);
      toastController.success({ title: t`Web Chat SDK published` });
    } catch (error) {
      toastController.error({ title: t`Failed to publish Web Chat SDK`, error });
    } finally {
      setWebChatSaving(false);
    }
  };

  const handleUpdateWebChatPublish = async () => {
    if (!webChatPublish) return;
    const allowedOrigins = parseWebChatOrigins(webChatOriginsText);
    if (allowedOrigins.length === 0) {
      toastController.error({ title: t`Add at least one allowed origin.` });
      return;
    }
    try {
      setWebChatSaving(true);
      const json = await api<AgentWebChatPublish>(`/agents/${agentId}/web-chat-publish/${webChatPublish.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          allowed_origins: allowedOrigins,
          welcome_message: webChatWelcomeMessage.trim(),
          rate_limit_per_minute: Number(webChatRateLimit) || 60,
          status: webChatPublish.status,
        }),
      });
      applyWebChatPublishState(json?.data || null);
      toastController.success({ title: t`Web Chat SDK settings saved` });
    } catch (error) {
      toastController.error({ title: t`Failed to save Web Chat SDK settings`, error });
    } finally {
      setWebChatSaving(false);
    }
  };

  const handleDeleteWebChatPublish = async () => {
    if (!webChatPublish) return;
    if (!window.confirm(t`Disable this Web Chat SDK publish key? Embedded chat widgets using it will stop working.`)) return;
    try {
      setWebChatSaving(true);
      await api(`/agents/${agentId}/web-chat-publish/${webChatPublish.id}`, { method: 'DELETE' });
      applyWebChatPublishState(null);
      toastController.success({ title: t`Web Chat SDK unpublished` });
    } catch (error) {
      toastController.error({ title: t`Failed to unpublish Web Chat SDK`, error });
    } finally {
      setWebChatSaving(false);
    }
  };

  const handleRotateWebChatPublishKey = async () => {
    if (!webChatPublish) return;
    if (!window.confirm(t`Generate a new publish key? Existing embedded chat widgets must be updated.`)) return;
    try {
      setWebChatSaving(true);
      const json = await api<AgentWebChatPublish>(`/agents/${agentId}/web-chat-publish/${webChatPublish.id}/rotate-key`, {
        method: 'POST',
      });
      applyWebChatPublishState(json?.data || null);
      toastController.success({ title: t`Web Chat publish key regenerated` });
    } catch (error) {
      toastController.error({ title: t`Failed to regenerate Web Chat publish key`, error });
    } finally {
      setWebChatSaving(false);
    }
  };

  const handleSaveSlackToken = async () => {
    if (!slackTokenForm.accessToken.trim() && !slackTokenForm.refreshToken.trim()) {
      toastController.error({ title: t`App configuration token is required` });
      return;
    }
    try {
      setSavingSlackToken(true);
      const headers = await getHeaders();
      const response = await fetch(`${baseUrl}/slack/app-builder/token`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          access_token: slackTokenForm.accessToken.trim(),
          refresh_token: slackTokenForm.refreshToken.trim(),
        }),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(text || `API ${response.status}`);
      }
      setSlackTokenForm({ accessToken: '', refreshToken: '' });
      setSlackTokenConfigured(true);
      toastController.success({ title: t`Slack app configuration token saved` });
    } catch (error) {
      toastController.error({ title: t`Failed to save Slack app configuration token`, error });
    } finally {
      setSavingSlackToken(false);
    }
  };

  const handleDeleteSlackToken = async () => {
    if (
      !window.confirm(
        t`Delete Slack app configuration token? You'll need to re-enter it to create new bots.`,
      )
    )
      return;
    try {
      setDeletingSlackToken(true);
      await integrationRequest('/slack/app-builder/token', { method: 'DELETE' });
      setSlackTokenConfigured(false);
      toastController.success({ title: t`Slack app configuration token deleted` });
    } catch (error) {
      toastController.error({ title: t`Failed to delete token`, error });
    } finally {
      setDeletingSlackToken(false);
    }
  };

  const handleSubmitLarkForm = async () => {
    if (!larkFormData.app_id.trim() || !larkFormData.app_secret.trim()) return;
    await handleCreateAndPublishLark(larkFormData);
  };

  const handleSubmitTelegramForm = async () => {
    const trimmed = telegramBotToken.trim();
    if (!/^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(trimmed)) return;
    await handleCreateAndPublishTelegram({ bot_token: trimmed });
  };

  const handleSubmitDingTalkForm = async () => {
    if (!dingTalkFormData.app_key.trim() || !dingTalkFormData.app_secret.trim()) {
      return;
    }
    await handleCreateAndPublishDingTalk({
      app_key: dingTalkFormData.app_key.trim(),
      app_secret: dingTalkFormData.app_secret.trim(),
    });
  };

  const handleSubmitWhatsAppForm = async () => {
    if (
      !whatsAppFormData.phone_number_id.trim() ||
      !whatsAppFormData.waba_id?.trim() ||
      !whatsAppFormData.access_token.trim() ||
      !whatsAppFormData.app_secret.trim() ||
      !whatsAppFormData.webhook_verify_token.trim()
    ) {
      return;
    }
    const registrationPin = whatsAppFormData.registration_pin?.trim();
    if (registrationPin && !/^\d{6}$/.test(registrationPin)) {
      toastController.error({ title: t`Registration PIN must be 6 digits.` });
      return;
    }
    await handleCreateAndPublishWhatsApp({
      phone_number_id: whatsAppFormData.phone_number_id.trim(),
      waba_id: whatsAppFormData.waba_id.trim(),
      access_token: whatsAppFormData.access_token.trim(),
      app_secret: whatsAppFormData.app_secret.trim(),
      webhook_verify_token: whatsAppFormData.webhook_verify_token.trim(),
      registration_pin: registrationPin || undefined,
    });
  };

  const refreshPublishChannels = async () => {
    const json = await api<PublishChannel[]>(`/agents/${agentId}/publish-channels`);
    onChannelsUpdate((json?.data || []) as PublishChannel[]);
  };

  const handleUnpublish = async (channel: PublishChannel) => {
    if (!window.confirm(t`Unpublish and delete this bot? This action cannot be undone.`)) return;
    try {
      setUnpublishingId(channel.id);
      await api(`/agents/${agentId}/publish-channels/${channel.id}`, { method: 'DELETE' });
      await refreshPublishChannels();
      toastController.success({ title: t`Unpublished successfully` });
    } catch (error) {
      toastController.error({ title: t`Failed to unpublish`, error });
    } finally {
      setUnpublishingId(null);
    }
  };

  const handleSetDefaultPublishChannel = async (channel: PublishChannel) => {
    try {
      setSettingDefaultId(channel.id);
      await api(`/agents/${agentId}/publish-channels/${channel.id}/default`, { method: 'POST' });
      await refreshPublishChannels();
      toastController.success({ title: t`Default channel updated` });
    } catch (error) {
      toastController.error({ title: t`Failed to update the default channel`, error });
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleCreateAndPublishSlack = async () => {
    const appName = (slackAppName.trim() || agentName).trim();
    if (!appName) {
      toastController.error({ title: t`Bot name is required` });
      return;
    }
    setDuplicateNameError(null);
    try {
      setPublishingTarget('slack');
      // Create Slack bot
      const data = await integrationRequest<SlackManagedAppSummary>('/slack/app-builder/apps', {
        method: 'POST',
        body: JSON.stringify({
          app_name: appName,
          agent_type: agentType || 'general',
          project_id: projectId || undefined,
          workspace_id: workspaceId || undefined,
        }),
      });

      if (data.install_url) {
        // OAuth required — open install window, bind AFTER user returns
        setInstallUrl(data.install_url);
        window.open(data.install_url, 'slack_install', 'width=600,height=700');
        const onFocus = () => {
          window.removeEventListener('focus', onFocus);
          // After user returns, check install status and bind if successful
          setTimeout(async () => {
            try {
              const status = await integrationRequest<{
                apps?: Array<{ app_id: string; installed?: boolean }>;
              }>('/slack/app-builder/status');
              const installed = status?.apps?.find(a => a.app_id === data.app_id)?.installed;
              if (!installed) {
                toastController.error({
                  title: t`Slack installation was not completed. Please try again.`,
                });
                // Cleanup the created app since install wasn't completed
                await integrationRequest(
                  `/slack/app-builder/apps/${encodeURIComponent(data.app_id)}`,
                  { method: 'DELETE' },
                ).catch(() => {});
                return;
              }
              // Installation confirmed — now bind to agent
              const bindHeaders = await getHeaders();
              const resp = await fetch(
                `${baseUrl}/agent-factory/agents/${agentId}/publish-channels`,
                {
                  method: 'POST',
                  headers: bindHeaders,
                  credentials: 'include',
                  body: JSON.stringify({
                    platform: 'slack',
                    external_ref_id: data.app_id,
                    external_name: data.app_name || appName,
                  }),
                },
              );
              if (!resp.ok) {
                const body = await resp.json().catch(() => ({}));
                throw new Error(body?.message || `API ${resp.status}`);
              }
              await refreshPublishChannels();
              toastController.success({ title: t`Slack bot published successfully` });
            } catch (err) {
              toastController.error({ title: t`Failed to complete Slack publish`, error: err });
            }
          }, 1000);
        };
        window.addEventListener('focus', onFocus);
        setSlackAppName('');
        toastController.success({ title: t`Complete Slack installation in the opened window.` });
      } else {
        // No OAuth needed — bind immediately
        const bindHeaders = await getHeaders();
        const resp = await fetch(`${baseUrl}/agent-factory/agents/${agentId}/publish-channels`, {
          method: 'POST',
          headers: bindHeaders,
          credentials: 'include',
          body: JSON.stringify({
            platform: 'slack',
            external_ref_id: data.app_id,
            external_name: data.app_name || appName,
          }),
        });
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({}));
          if (body?.error === 'bot_name_duplicate') {
            setDuplicateNameError(
              t`A bot named "${appName}" already exists on Slack. Choose a different name.`,
            );
            await integrationRequest(`/slack/app-builder/apps/${encodeURIComponent(data.app_id)}`, {
              method: 'DELETE',
            }).catch(() => {});
            return;
          }
          throw new Error(body?.message || `API ${resp.status}`);
        }
        await refreshPublishChannels();
        setSlackAppName('');
        toastController.success({ title: t`Slack bot created and published` });
      }
    } catch (error) {
      toastController.error({ title: t`Failed to create Slack bot`, error });
    } finally {
      setPublishingTarget(null);
    }
  };

  const handleCreateAndPublishLark = async (formData: FeishuBotFormData) => {
    setDuplicateNameError(null);
    try {
      setSavingLarkBot(true);
      // Create Lark bot
      const created = await integrationRequest<FeishuBot>('/feishu/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          bot_name: formData.bot_name,
          app_id: formData.app_id,
          app_secret: formData.app_secret,
          verification_token: formData.verification_token || undefined,
          encrypt_key: formData.encrypt_key || undefined,
          project_id: projectId || undefined,
          workspace_id: workspaceId || undefined,
          source: 'app_factory',
        }),
      });
      // Bind to agent
      const resp = await fetch(`${baseUrl}/agent-factory/agents/${agentId}/publish-channels`, {
        method: 'POST',
        headers: await getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          platform: 'lark',
          external_ref_id: created.app_id,
          external_name: created.bot_name,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        if (body?.error === 'bot_name_duplicate') {
          setDuplicateNameError(
            t`A bot named "${formData.bot_name}" already exists on Lark. Choose a different name.`,
          );
          // Rollback
          await integrationRequest(
            `/feishu/app-builder/bots/${encodeURIComponent(created.app_id)}`,
            { method: 'DELETE' },
          ).catch(() => {});
          return;
        }
        throw new Error(body?.message || `API ${resp.status}`);
      }
      await refreshPublishChannels();
      toastController.success({ title: t`Lark bot created and published` });
    } catch (error) {
      toastController.error({ title: t`Failed to create Lark bot`, error });
    } finally {
      setSavingLarkBot(false);
    }
  };

  const handleCreateAndPublishTelegram = async (formData: TelegramBotFormData) => {
    setDuplicateNameError(null);
    try {
      setSavingTelegramBot(true);
      // Create Telegram bot
      const created = await integrationRequest<TelegramBot>('/telegram/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          bot_token: formData.bot_token,
          project_id: projectId || undefined,
          workspace_id: workspaceId || undefined,
          source: 'app_factory',
        }),
      });
      const botName = created.bot_name || created.bot_username || created.bot_id;
      // Bind to agent
      const resp = await fetch(`${baseUrl}/agent-factory/agents/${agentId}/publish-channels`, {
        method: 'POST',
        headers: await getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          platform: 'telegram',
          external_ref_id: created.bot_id,
          external_name: botName,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        if (body?.error === 'bot_name_duplicate') {
          setDuplicateNameError(
            t`A bot named "${botName}" already exists on Telegram. Choose a different name.`,
          );
          // Rollback
          await integrationRequest(
            `/telegram/app-builder/bots/${encodeURIComponent(created.bot_id)}`,
            { method: 'DELETE' },
          ).catch(() => {});
          return;
        }
        throw new Error(body?.message || `API ${resp.status}`);
      }
      await refreshPublishChannels();
      toastController.success({ title: t`Telegram bot created and published` });
    } catch (error) {
      toastController.error({ title: t`Failed to create Telegram bot`, error });
    } finally {
      setSavingTelegramBot(false);
    }
  };

  const handleCreateAndPublishDingTalk = async (formData: DingTalkBotFormData) => {
    setDuplicateNameError(null);
    try {
      setSavingDingTalkBot(true);
      const created = await integrationRequest<DingTalkBot>('/dingtalk/app-builder/bots', {
        method: 'POST',
        body: JSON.stringify({
          app_key: formData.app_key,
          app_secret: formData.app_secret,
          bot_name: agentName || formData.app_key,
          project_id: projectId || undefined,
          workspace_id: workspaceId || undefined,
          source: 'app_factory',
        }),
      });
      const botId = created.bot_id || created.app_key || formData.app_key;
      const botName = created.bot_name || created.app_key || formData.app_key;
      const resp = await fetch(`${baseUrl}/agent-factory/agents/${agentId}/publish-channels`, {
        method: 'POST',
        headers: await getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          platform: 'dingtalk',
          external_ref_id: botId,
          external_name: botName,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        if (body?.error === 'bot_name_duplicate') {
          setDuplicateNameError(t`A bot named "${botName}" already exists on DingTalk. Choose a different name.`);
          await integrationRequest(`/dingtalk/app-builder/bots/${encodeURIComponent(botId)}`, { method: 'DELETE' }).catch(() => {});
          return;
        }
        throw new Error(body?.message || `API ${resp.status}`);
      }
      await refreshPublishChannels();
      toastController.success({ title: t`DingTalk bot created and published` });
    } catch (error) {
      toastController.error({ title: t`Failed to create DingTalk bot`, error });
    } finally {
      setSavingDingTalkBot(false);
    }
  };

  const handleCreateAndPublishWhatsApp = async (formData: WhatsAppPhoneFormData) => {
    setDuplicateNameError(null);
    try {
      setSavingWhatsAppPhone(true);
      const created = await integrationRequest<WhatsAppPhone>('/whatsapp/app-builder/phones', {
        method: 'POST',
        body: JSON.stringify({
          phone_number_id: formData.phone_number_id,
          waba_id: formData.waba_id,
          access_token: formData.access_token,
          app_secret: formData.app_secret,
          webhook_verify_token: formData.webhook_verify_token,
          registration_pin: formData.registration_pin || undefined,
          project_id: projectId || undefined,
          workspace_id: workspaceId || undefined,
          source: 'app_factory',
        }),
      });
      const phoneNumberId = created.phone_number_id || formData.phone_number_id;
      const phoneName = created.verified_name || created.display_phone_number || phoneNumberId;
      const resp = await fetch(`${baseUrl}/agent-factory/agents/${agentId}/publish-channels`, {
        method: 'POST',
        headers: await getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          platform: 'whatsapp',
          external_ref_id: phoneNumberId,
          external_name: phoneName,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        if (body?.error === 'bot_name_duplicate') {
          setDuplicateNameError(t`A phone named "${phoneName}" already exists on WhatsApp. Choose a different number.`);
          await integrationRequest(`/whatsapp/app-builder/phones/${encodeURIComponent(phoneNumberId)}`, { method: 'DELETE' }).catch(() => {});
          return;
        }
        throw new Error(body?.message || `API ${resp.status}`);
      }
      await refreshPublishChannels();
      toastController.success({ title: t`WhatsApp phone created and published` });
    } catch (error) {
      toastController.error({ title: t`Failed to create WhatsApp phone`, error });
    } finally {
      setSavingWhatsAppPhone(false);
    }
  };

  const handlePublishToHttpApi = async () => {
    try {
      setPublishingTarget('http_api');
      await api(`/agents/${agentId}/publish-channels`, {
        method: 'POST',
        body: JSON.stringify({
          platform: 'http_api',
          external_ref_id: httpApiEndpoint,
          external_name: 'HTTP API',
        }),
      });
      await refreshPublishChannels();
      toastController.success({ title: t`HTTP API published successfully!` });
    } catch (error) {
      toastController.error({ title: t`Failed to publish HTTP API`, error });
    } finally {
      setPublishingTarget(null);
    }
  };

  return (
    <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-publish-default-set-default'>
      <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
        <Trans>Publish</Trans>
      </h3>

      {publishChannels.length > 0 && (
        <div className='flex flex-col gap-2 mb-2'>
          {publishChannels.map(channel => (
            <div
              key={channel.id}
              className='flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-success-50 border border-success-200'
            >
              <span className='inline-flex items-center gap-1.5 text-xs text-success-700'>
                {channel.platform === 'slack' && <SlackColorIcon className='w-3.5 h-3.5' />}
                {isLarkPlatform(channel.platform) && <FeishuColorIcon className='w-3.5 h-3.5' />}
                {channel.platform === 'telegram' && <TelegramColorIcon className='w-3.5 h-3.5' />}
                {isDingTalkPlatform(channel.platform) && <DingTalkColorIcon className='w-3.5 h-3.5' />}
                {isWhatsAppPlatform(channel.platform) && <WhatsappColorIcon className='w-3.5 h-3.5' />}
                {isHttpApiPlatform(channel.platform) && <Globe className='w-3 h-3' />}
                {channel.platform === 'slack'
                  ? 'Slack'
                  : isLarkPlatform(channel.platform)
                    ? 'Lark'
                    : channel.platform === 'telegram'
                      ? 'Telegram'
                      : isDingTalkPlatform(channel.platform)
                        ? 'DingTalk'
                        : isWhatsAppPlatform(channel.platform)
                          ? 'WhatsApp'
                          : isHttpApiPlatform(channel.platform)
                            ? 'HTTP API'
                            : channel.platform}
                {channel.external_name && ` · ${channel.external_name}`}
              </span>
              <div className='flex items-center gap-1'>
                {channel.is_default ? (
                  <span className='text-[10px] px-1.5 py-0.5 rounded bg-success-100 text-success-700'>
                    <Trans>Default</Trans>
                  </span>
                ) : (
                  <Button
                    size='sm'
                    variant='light'
                    isLoading={settingDefaultId === channel.id}
                    onPress={() => void handleSetDefaultPublishChannel(channel)}
                  >
                    <Trans>Set default</Trans>
                  </Button>
                )}
                <Button
                  size='sm'
                  variant='light'
                  color='danger'
                  isLoading={unpublishingId === channel.id}
                  onPress={() => void handleUnpublish(channel)}
                >
                  <Trans>Unpublish</Trans>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {duplicateNameError && (
        <div className='rounded-lg border border-warning-200 bg-warning-50 p-3 text-xs text-warning-700'>
          {duplicateNameError}
          <Button
            size='sm'
            variant='light'
            className='ml-2'
            onPress={() => setDuplicateNameError(null)}
          >
            <Trans>Dismiss</Trans>
          </Button>
        </div>
      )}

      <Select
        label={t`Publish channel`}
        size={32}
        selectedKeys={[selectedPublishTarget]}
        onSelectionChange={keys => {
          const value = Array.from(keys)[0] as PublishTarget | undefined;
          if (value) setSelectedPublishTarget(value);
        }}
      >
        <SelectItem key='slack'>Slack</SelectItem>
        <SelectItem key='lark'>Lark</SelectItem>
        <SelectItem key='telegram'>Telegram</SelectItem>
        <SelectItem key='dingtalk'>DingTalk</SelectItem>
        <SelectItem key='whatsapp'>WhatsApp</SelectItem>
        <SelectItem key='http_api'>HTTP API</SelectItem>
        <SelectItem key='web_chat'>Web Chat SDK</SelectItem>
      </Select>

      {/* ---- Slack ---- */}
      {selectedPublishTarget === 'slack' && (
        <div className='flex flex-col gap-3 rounded-lg border border-default-200 p-3'>
          <div className='flex items-center gap-2 text-sm font-medium'>
            <SlackColorIcon className='w-4 h-4' />
            <Trans>Publish to Slack</Trans>
          </div>

          {/* ---- Step 1: App configuration token (always on top) ---- */}
          <div className='flex flex-col gap-2 rounded-lg border border-default-200 bg-default-50 p-3'>
            <div className='flex items-center justify-between'>
              <span className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                <Trans>App configuration token</Trans>
              </span>
              {slackTokenConfigured === true && (
                <span className='inline-flex items-center gap-1 text-xs text-success-600'>
                  <Check className='w-3 h-3' />
                  <Trans>Configured</Trans>
                </span>
              )}
            </div>
            {slackTokenConfigured === null ? (
              <div className='flex justify-center py-2'>
                <Spinner size='sm' />
              </div>
            ) : slackTokenConfigured === false ? (
              <SlackTokenSetupCard
                status={null}
                accessToken={slackTokenForm.accessToken}
                refreshToken={slackTokenForm.refreshToken}
                saving={savingSlackToken}
                onTokenChange={patch => setSlackTokenForm(prev => ({ ...prev, ...patch }))}
                onSaveToken={handleSaveSlackToken}
              />
            ) : (
              <div className='flex items-center justify-between'>
                <span className='text-xs text-default-500'>
                  <Trans>Access &amp; refresh tokens are saved.</Trans>
                </span>
                <Button
                  size='sm'
                  variant='light'
                  color='danger'
                  isLoading={deletingSlackToken}
                  onPress={handleDeleteSlackToken}
                >
                  <Trans>Delete token</Trans>
                </Button>
              </div>
            )}
          </div>

          {/* ---- Step 2: Bot name + publish (below, visually separated) ---- */}
          {slackChannel ? (
            <div className='rounded-lg border border-success-200 bg-success-50 p-3 text-xs text-success-700'>
              <Trans>Published as</Trans>: <strong>{slackChannel.external_name}</strong>
            </div>
          ) : (
            slackTokenConfigured === true && (
              <div className='flex flex-col gap-2 rounded-lg border border-default-200 p-3'>
                <span className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                  <Trans>Bot name</Trans>
                </span>
                <Input
                  label={t`Slack bot name`}
                  value={slackAppName}
                  onValueChange={val => {
                    setSlackAppName(val);
                    setDuplicateNameError(null);
                  }}
                  placeholder={agentName || t`My agent bot`}
                />
                <Button
                  size='sm'
                  color='primary'
                  variant='flat'
                  isLoading={publishingTarget === 'slack'}
                  onPress={handleCreateAndPublishSlack}
                >
                  <Trans>Create bot and publish</Trans>
                </Button>
                {installUrl && (
                  <p className='text-xs text-default-400'>
                    <Trans>Bot created. Finish Slack installation in the opened window.</Trans>
                  </p>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* ---- Lark ---- */}
      {selectedPublishTarget === 'lark' && (
        <div className='flex flex-col gap-3 rounded-lg border border-default-200 p-3'>
          <div className='flex items-center gap-2 text-sm font-medium'>
            <FeishuColorIcon className='w-4 h-4' />
            <Trans>Publish to Lark</Trans>
          </div>
          {larkChannel ? (
            <div className='text-xs text-success-700'>
              <Trans>Published as</Trans>: <strong>{larkChannel.external_name}</strong>
            </div>
          ) : (
            <FeishuSetupGuide
              includePostConnectSteps
              webhookURL={larkWebhookURL}
              idPrefix='feishu-setup-agent-factory-'
              credentialInputs={
                <div className='flex flex-col gap-2'>
                  <Input
                    label={t`Bot name`}
                    value={larkFormData.bot_name}
                    onValueChange={val => setLarkFormData(prev => ({ ...prev, bot_name: val }))}
                    placeholder={agentName || t`My agent bot`}
                  />
                  <Input
                    label={t`App ID`}
                    name={`agent-factory-lark-app-id-${agentId}`}
                    value={larkFormData.app_id}
                    onValueChange={val => setLarkFormData(prev => ({ ...prev, app_id: val }))}
                    placeholder='cli_xxx'
                    autoComplete='off'
                  />
                  <Input
                    label={t`App secret`}
                    name={`agent-factory-lark-app-secret-${agentId}`}
                    type='password'
                    value={larkFormData.app_secret}
                    onValueChange={val => setLarkFormData(prev => ({ ...prev, app_secret: val }))}
                    autoComplete='new-password'
                  />
                  <Input
                    label={t`Verification token (optional)`}
                    name={`agent-factory-lark-verification-token-${agentId}`}
                    value={larkFormData.verification_token}
                    onValueChange={val =>
                      setLarkFormData(prev => ({ ...prev, verification_token: val }))
                    }
                    autoComplete='off'
                  />
                  <Input
                    label={t`Encrypt key (optional)`}
                    name={`agent-factory-lark-encrypt-key-${agentId}`}
                    value={larkFormData.encrypt_key}
                    onValueChange={val => setLarkFormData(prev => ({ ...prev, encrypt_key: val }))}
                    autoComplete='new-password'
                  />
                  <Button
                    size='sm'
                    color='primary'
                    variant='flat'
                    isLoading={savingLarkBot}
                    isDisabled={!larkFormData.app_id.trim() || !larkFormData.app_secret.trim()}
                    onPress={handleSubmitLarkForm}
                  >
                    <Trans>Connect and publish</Trans>
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}

      {/* ---- Telegram ---- */}
      {selectedPublishTarget === 'telegram' && (
        <div className='flex flex-col gap-3 rounded-lg border border-default-200 p-3'>
          <div className='flex items-center gap-2 text-sm font-medium'>
            <TelegramColorIcon className='w-4 h-4' />
            <Trans>Publish to Telegram</Trans>
          </div>
          {telegramChannel ? (
            <div className='text-xs text-success-700'>
              <Trans>Published as</Trans>: <strong>{telegramChannel.external_name}</strong>
            </div>
          ) : (
            <TelegramSetupGuide
              idPrefix='telegram-setup-agent-factory-'
              tokenInput={
                <div className='flex flex-col gap-2'>
                  <Input
                    label={t`Bot token`}
                    value={telegramBotToken}
                    onValueChange={setTelegramBotToken}
                    placeholder='123456789:AAH...'
                  />
                  <Button
                    size='sm'
                    color='primary'
                    variant='flat'
                    isLoading={savingTelegramBot}
                    isDisabled={!/^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(telegramBotToken.trim())}
                    onPress={handleSubmitTelegramForm}
                  >
                    <Trans>Connect and publish</Trans>
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}

      {/* ---- DingTalk ---- */}
      {selectedPublishTarget === 'dingtalk' && (
        <div className='flex flex-col gap-3 rounded-lg border border-default-200 p-3'>
          <div className='flex items-center gap-2 text-sm font-medium'>
            <DingTalkColorIcon className='w-4 h-4' />
            <Trans>Publish to DingTalk</Trans>
          </div>
          {dingTalkChannel ? (
            <div className='text-xs text-success-700'>
              <Trans>Published as</Trans>: <strong>{dingTalkChannel.external_name}</strong>
            </div>
          ) : (
            <DingTalkSetupGuide
              webhookURL={dingTalkWebhookURL}
              idPrefix='dingtalk-setup-agent-factory-'
              credentialInputs={
                <div className='flex flex-col gap-2'>
                  <Input
                    label={t`App key`}
                    name={`agent-factory-dingtalk-app-key-${agentId}`}
                    value={dingTalkFormData.app_key}
                    onValueChange={val => setDingTalkFormData(prev => ({ ...prev, app_key: val }))}
                    placeholder='ding...'
                    autoComplete='off'
                  />
                  <Input
                    label={t`App secret`}
                    name={`agent-factory-dingtalk-app-secret-${agentId}`}
                    type='password'
                    value={dingTalkFormData.app_secret}
                    onValueChange={val => setDingTalkFormData(prev => ({ ...prev, app_secret: val }))}
                    autoComplete='new-password'
                  />
                  <Button
                    size='sm'
                    color='primary'
                    variant='flat'
                    isLoading={savingDingTalkBot}
                    isDisabled={!dingTalkFormData.app_key.trim() || !dingTalkFormData.app_secret.trim()}
                    onPress={handleSubmitDingTalkForm}
                  >
                    <Trans>Connect and publish</Trans>
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}

      {/* ---- WhatsApp ---- */}
      {selectedPublishTarget === 'whatsapp' && (
        <div className='flex flex-col gap-3 rounded-lg border border-default-200 p-3'>
          <div className='flex items-center gap-2 text-sm font-medium'>
            <WhatsappColorIcon className='w-4 h-4' />
            <Trans>Publish to WhatsApp</Trans>
          </div>
          {whatsAppChannel ? (
            <div className='text-xs text-success-700'>
              <Trans>Published as</Trans>: <strong>{whatsAppChannel.external_name}</strong>
            </div>
          ) : (
            <WhatsAppSetupGuide
              idPrefix='whatsapp-setup-agent-factory-'
              webhookURL={whatsAppWebhookURL}
              verifyToken={whatsAppFormData.webhook_verify_token}
              verifyTokenLoading={whatsAppWebhookSetupLoading}
              verifyTokenError={whatsAppWebhookSetupError}
              onRetryPrepareVerifyToken={prepareWhatsAppWebhookSetup}
              credentialInputs={
                <div className='flex flex-col gap-2'>
                  <Input
                    label={t`Phone number ID`}
                    name={`agent-factory-whatsapp-phone-number-id-${agentId}`}
                    value={whatsAppFormData.phone_number_id}
                    onValueChange={val => setWhatsAppFormData(prev => ({ ...prev, phone_number_id: val }))}
                    autoComplete='off'
                  />
                  <Input
                    label={t`WABA ID`}
                    name={`agent-factory-whatsapp-waba-id-${agentId}`}
                    value={whatsAppFormData.waba_id || ''}
                    onValueChange={val => setWhatsAppFormData(prev => ({ ...prev, waba_id: val }))}
                    autoComplete='off'
                  />
                  <Input
                    label={t`Access token`}
                    name={`agent-factory-whatsapp-access-token-${agentId}`}
                    type='password'
                    value={whatsAppFormData.access_token}
                    onValueChange={val => setWhatsAppFormData(prev => ({ ...prev, access_token: val }))}
                    autoComplete='new-password'
                  />
                  <Input
                    label={t`App secret`}
                    name={`agent-factory-whatsapp-app-secret-${agentId}`}
                    type='password'
                    value={whatsAppFormData.app_secret}
                    onValueChange={val => setWhatsAppFormData(prev => ({ ...prev, app_secret: val }))}
                    autoComplete='new-password'
                  />
                  <div className='flex gap-2'>
                    <Input
                      label={t`Registration PIN (optional)`}
                      name={`agent-factory-whatsapp-registration-pin-${agentId}`}
                      value={whatsAppFormData.registration_pin || ''}
                      onValueChange={val =>
                        setWhatsAppFormData(prev => ({
                          ...prev,
                          registration_pin: normalizeWhatsAppRegistrationPIN(val),
                        }))
                      }
                      placeholder='000000'
                      autoComplete='off'
                    />
                    <Button
                      size='sm'
                      variant='flat'
                      className='self-end'
                      onPress={() =>
                        setWhatsAppFormData(prev => ({
                          ...prev,
                          registration_pin: generateWhatsAppRegistrationPIN(),
                        }))
                      }
                    >
                      <Trans>Generate</Trans>
                    </Button>
                  </div>
                  <Button
                    size='sm'
                    color='primary'
                    variant='flat'
                    isLoading={savingWhatsAppPhone}
                    isDisabled={
                      whatsAppWebhookSetupLoading ||
                      !whatsAppFormData.phone_number_id.trim() ||
                      !whatsAppFormData.waba_id?.trim() ||
                      !whatsAppFormData.access_token.trim() ||
                      !whatsAppFormData.app_secret.trim() ||
                      !whatsAppFormData.webhook_verify_token.trim()
                    }
                    onPress={handleSubmitWhatsAppForm}
                  >
                    <Trans>Connect and publish</Trans>
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}

      {/* ---- HTTP API ---- */}
      {selectedPublishTarget === 'http_api' && (
        <div className='flex flex-col gap-3 p-3 rounded-lg border border-default-200'>
          <div className='flex items-center justify-between gap-3'>
            <div className='flex items-center gap-2 text-sm font-medium'>
              <Globe className='w-4 h-4 text-default-500' />
              <Trans>Publish as HTTP API</Trans>
            </div>
            {!httpApiChannel && (
              <Button
                size='sm'
                color='primary'
                variant='flat'
                isLoading={publishingTarget === 'http_api'}
                onPress={handlePublishToHttpApi}
              >
                <Trans>Publish HTTP API</Trans>
              </Button>
            )}
          </div>
          {httpApiChannel && (
            <div className='text-xs text-success-700'>
              <Trans>HTTP API is published.</Trans>
            </div>
          )}
          <HTTPAPIPlayground agentId={agentId} agentName={agentName} />
        </div>
      )}

      {/* ---- Web Chat SDK ---- */}
      {selectedPublishTarget === 'web_chat' && (
        <div className='flex flex-col gap-3 p-3 rounded-lg border border-default-200'>
          <div className='flex items-center justify-between gap-3'>
            <div className='flex items-center gap-2 text-sm font-medium'>
              <MessageSquare className='w-4 h-4 text-default-500' />
              <Trans>Publish as Web Chat SDK</Trans>
            </div>
            {webChatLoading && <Spinner size='sm' />}
          </div>

          <Textarea
            label={t`Allowed origins`}
            value={webChatOriginsText}
            onValueChange={setWebChatOriginsText}
            placeholder={'https://customer.com\nhttps://app.customer.com'}
            minRows={2}
            maxRows={5}
          />
          <Input
            label={t`Welcome message`}
            value={webChatWelcomeMessage}
            onValueChange={setWebChatWelcomeMessage}
            placeholder={t`Hi, how can I help?`}
          />
          <Input
            label={t`Rate limit per minute`}
            type='number'
            min={1}
            max={600}
            value={webChatRateLimit}
            onValueChange={setWebChatRateLimit}
          />

          <div className='flex flex-wrap gap-2'>
            {webChatPublish ? (
              <>
                <Button
                  size='sm'
                  color='primary'
                  variant='flat'
                  isLoading={webChatSaving}
                  onPress={handleUpdateWebChatPublish}
                >
                  <Trans>Save SDK settings</Trans>
                </Button>
                <Button
                  size='sm'
                  variant='flat'
                  isLoading={webChatSaving}
                  onPress={handleRotateWebChatPublishKey}
                >
                  <Trans>Regenerate key</Trans>
                </Button>
                <Button
                  size='sm'
                  color='danger'
                  variant='light'
                  isLoading={webChatSaving}
                  onPress={handleDeleteWebChatPublish}
                >
                  <Trans>Unpublish SDK</Trans>
                </Button>
              </>
            ) : (
              <Button
                size='sm'
                color='primary'
                variant='flat'
                isLoading={webChatSaving}
                onPress={handleCreateWebChatPublish}
              >
                <Trans>Publish Web Chat SDK</Trans>
              </Button>
            )}
          </div>

          {webChatPublish && (
            <div className='flex flex-col gap-3 rounded-lg border border-success-200 bg-success-50 p-3'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex flex-col gap-1'>
                  <span className='text-xs font-medium text-success-700'>
                    <Trans>Web Chat SDK is published.</Trans>
                  </span>
                  <code className='text-[11px] text-success-700'>
                    {webChatPublish.publish_key_prefix}...
                  </code>
                </div>
                {webChatPublishKey && (
                  <Button
                    size='sm'
                    variant='flat'
                    onPress={() => handleCopyText(webChatPublishKey)}
                  >
                    <Copy className='w-3.5 h-3.5' />
                    <Trans>Copy key</Trans>
                  </Button>
                )}
              </div>

              <div className='flex items-center gap-2 rounded bg-background-secondary-v2 px-3 py-2'>
                <code className='flex-1 min-w-0 truncate text-xs font-mono text-text-primary-v2'>
                  {webChatSDKUrl}
                </code>
                <Button isIconOnly size='sm' variant='light' onPress={() => handleCopyText(webChatSDKUrl)}>
                  <Copy className='w-3.5 h-3.5' />
                </Button>
              </div>

              <div className='rounded bg-background-secondary-v2 p-3'>
                <div className='mb-2 flex items-center justify-between gap-2'>
                  <span className='text-xs font-medium text-text-primary-v2'>
                    <Trans>Embed code</Trans>
                  </span>
                  <Button
                    size='sm'
                    variant='light'
                    isDisabled={!webChatEmbedCode}
                    onPress={() => webChatEmbedCode && handleCopyText(webChatEmbedCode)}
                  >
                    <Copy className='w-3.5 h-3.5' />
                    <Trans>Copy</Trans>
                  </Button>
                </div>
                <pre className='max-h-48 overflow-auto whitespace-pre-wrap break-all text-[11px] leading-5 text-text-primary-v2'>
                  {webChatEmbedCode || t`Publish key is only shown once. Recreate the SDK publish if you need a new key.`}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function TemplateCard({ template, onClick }: { template: AgentTemplate; onClick: () => void }) {
  return (
    <div
      className='flex flex-col gap-2 p-4 rounded-xl border border-default-200 hover:border-primary-300 hover:shadow-sm cursor-pointer transition-all bg-content1'
      onClick={onClick}
    >
      <div className='flex items-center gap-2'>
        <div className='w-8 h-8 rounded-lg bg-default-100 flex items-center justify-center text-default-500'>
          <Bot className='w-5 h-5' />
        </div>
        <h3 className='font-semibold text-sm text-foreground'>{template.name}</h3>
      </div>
      <p className='text-xs text-default-500 line-clamp-2'>{template.description}</p>
    </div>
  );
}

type WorkspaceBindingOption = {
  project?: ProjectModel;
  workspaceId: string;
  projectName: string;
  projectPath: string;
  label: string;
  searchText: string;
  unavailable?: boolean;
};

function getProjectBindingWorkspace(project: ProjectModel) {
  return (
    project.activeWorkspace ??
    project.baseWorkspace ??
    project.visibleWorkspaces[0] ??
    project.workspaces[0]
  );
}

function WorkspaceBindingPicker({
  projects,
  workspaceId,
  boundWorkspaceId,
  boundWorkspaceMissing,
  onWorkspaceChange,
  idPrefix = '',
}: {
  projects: ProjectModel[];
  workspaceId: string;
  boundWorkspaceId: string;
  boundWorkspaceMissing: boolean;
  onWorkspaceChange: (workspaceId: string) => void;
  idPrefix?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const workspaceOptions = useMemo<WorkspaceBindingOption[]>(() => {
    const availableOptions = projects.reduce<WorkspaceBindingOption[]>((options, project) => {
      const workspace = getProjectBindingWorkspace(project);
      if (!workspace) return options;

      const projectName = project.name || project.path || String(project.id);
      const projectPath = project.path || projectName;

      options.push({
        project,
        workspaceId: workspace.id,
        projectName,
        projectPath,
        label: projectName,
        searchText: [projectName, projectPath, String(project.id), workspace.id]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      });

      return options;
    }, []);

    if (!boundWorkspaceMissing) {
      return availableOptions;
    }

    const unavailableWorkspaceId = boundWorkspaceId.trim();
    return [
      {
        workspaceId: unavailableWorkspaceId,
        projectName: unavailableWorkspaceId,
        projectPath: t`unavailable`,
        label: `${unavailableWorkspaceId} (${t`unavailable`})`,
        searchText: unavailableWorkspaceId.toLowerCase(),
        unavailable: true,
      },
      ...availableOptions,
    ];
  }, [boundWorkspaceId, boundWorkspaceMissing, projects]);

  const selectedOption = useMemo(
    () => workspaceOptions.find(option => option.workspaceId === workspaceId),
    [workspaceId, workspaceOptions],
  );

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return workspaceOptions;
    return workspaceOptions.filter(option => option.searchText.includes(normalizedQuery));
  }, [query, workspaceOptions]);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      setQuery('');
    }
  };

  const handleCreateProject = () => {
    setIsOpen(false);
    appViewModel.openCreateProject('local', project => {
      if (!project) return;
      const workspace = getProjectBindingWorkspace(project);
      if (workspace) {
        onWorkspaceChange(workspace.id);
      }
    });
  };

  const handleSelectWorkspace = (option: WorkspaceBindingOption) => {
    if (option.unavailable) return;
    onWorkspaceChange(option.workspaceId);
    setIsOpen(false);
  };

  const triggerText = selectedOption?.label || workspaceId || t`Select or create project`;

  return (
    <Popover
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      placement='bottom-start'
      offset={8}
      triggerScaleOnOpen={false}
    >
      <PopoverTrigger className='outline-none'>
        <button
          type='button'
          className='flex h-12 w-full items-center justify-between gap-3 rounded-lg border border-default-200 bg-default-50 px-3 text-left transition-colors hover:bg-default-100'
         data-testid={`${idPrefix}button-select-workspace`}>
          <div className='flex min-w-0 flex-col gap-0.5'>
            <span className='text-[11px] leading-4 text-default-500'>
              <Trans>Select workspace</Trans>
            </span>
            <span
              className={`truncate text-sm leading-5 ${
                selectedOption || workspaceId ? 'text-foreground' : 'text-default-400'
              }`}
            >
              {triggerText}
            </span>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-default-400 transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className='!w-[520px] max-w-[calc(100vw-32px)] overflow-hidden rounded-xl !p-0 text-left'>
        <div className='flex w-full flex-col items-stretch'>
          <div className='grid !w-full grid-cols-[20px_minmax(0,1fr)_20px] items-center justify-items-start gap-3 border-b border-default-200 px-5 py-3.5 text-left'>
            <Search className='h-5 w-5 text-default-400' />
            <input
              autoFocus
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  setIsOpen(false);
                }
              }}
              placeholder={t`Search projects`}
              className='w-full min-w-0 bg-transparent text-left text-sm leading-5 text-foreground outline-none placeholder:text-default-400'
             data-testid={`${idPrefix}input-t-search-projects`} />
            <span aria-hidden='true' />
          </div>

          <button
            type='button'
            onClick={handleCreateProject}
            className='grid !w-full grid-cols-[20px_minmax(0,1fr)_20px] items-center justify-items-start gap-3 border-b border-default-200 px-5 py-3.5 text-left text-sm font-medium leading-5 text-foreground transition-colors hover:bg-default-100'
           data-testid={`${idPrefix}button-new-project`}>
            <SquarePlus className='h-5 w-5 text-default-600' />
            <span className='min-w-0 truncate text-left'>
              <Trans>New project</Trans>
            </span>
            <span aria-hidden='true' />
          </button>

          <div className='max-h-[360px] w-full overflow-y-auto py-1.5'>
            {filteredOptions.length > 0 ? (
              filteredOptions.map(option => {
                const selected = option.workspaceId === workspaceId;
                return (
                  <button
                    key={`${option.unavailable ? 'missing' : option.project?.id}-${option.workspaceId}`}
                    type='button'
                    disabled={option.unavailable}
                    onClick={() => handleSelectWorkspace(option)}
                    className={`grid !w-full grid-cols-[20px_minmax(0,1fr)_20px] items-center justify-items-start gap-3 px-5 py-3 text-left transition-colors ${
                      selected ? 'bg-primary-50' : 'hover:bg-default-100'
                    } ${option.unavailable ? 'cursor-not-allowed opacity-60' : ''}`}
                   data-testid={`${idPrefix}button-${option.workspaceId}`}>
                    <Folder className='h-5 w-5 text-default-600' />
                    <div className='min-w-0 justify-self-stretch text-left'>
                      <div className='truncate text-left text-sm font-medium leading-5 text-foreground'>
                        {option.projectName}
                      </div>
                      <div className='truncate text-left text-xs leading-5 text-default-500'>
                        {option.projectPath}
                      </div>
                    </div>
                    {selected ? <Check className='h-5 w-5 justify-self-end text-primary' /> : <span aria-hidden='true' />}
                  </button>
                );
              })
            ) : (
              <div className='px-5 py-6 text-left text-sm leading-5 text-default-400'>
                <Trans>No matching projects</Trans>
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AgentFactoryChatMessage({ message }: { message: AgentFactoryDraftMessage }) {
  const markdownComponents = useMemo(
    () => createMarkdownComponents({ markdownSource: message.content }),
    [message.content],
  );

  if (message.role === 'user') {
    return (
      <div className='group relative flex flex-col items-end self-end max-w-[80%] min-w-0 rounded-[6px]'>
        <div className='user-message-bubble w-fit max-w-full flex flex-col gap-2 bg-background-feed-user-background-v2 border-[0.5px] border-border-clear-15-10-v2 text-black-clear-85-v2 px-[8px] py-[6px] rounded-tl-[6px] rounded-[6px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.04)] overflow-hidden text-[13px] leading-[20px] break-words whitespace-pre-wrap'>
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className='group/msg relative flex flex-col w-full'>
      <AssistantAvatar showName={false} size={24} />
      <div className='relative flex items-start justify-between w-full rounded-[8px] border-[0.5px] border-transparent mt-[8px]'>
        <div data-text-selectable='true' className='flex-1 w-full text-sm text-clear-800'>
          <MemoizedMarkdown content={message.content} components={markdownComponents} />
        </div>
      </div>
    </div>
  );
}

export type AgentFactoryPageMode =
  | 'quickstart'
  | 'template-detail'
  | 'publish'
  | 'agents-list'
  | 'edit-agent';

interface AgentFactorySectionProps {
  /** When provided, overrides the internal page mode */
  externalPageMode?: AgentFactoryPageMode;
  /** Called when internal navigation changes page */
  onPageModeChange?: (mode: AgentFactoryPageMode) => void;
  /** When in publish mode, preselect this agent id (null = let user choose) */
  externalPublishAgentId?: number | null;
  /** Workbench bridge for opening chats from embedded web/desktop surfaces. */
  startChatWorkbenchModel?: Pick<PluginTryInChatWorkbenchModel, 'openProjectTask'>;
}

export const AgentFactorySection = observer(
  ({
    externalPageMode,
    onPageModeChange,
    externalPublishAgentId,
    startChatWorkbenchModel,
  }: AgentFactorySectionProps) => {
  type PageMode = AgentFactoryPageMode;

  const { setPage, goPublish } = useAgentFactoryNav();

  const [internalPageMode, setInternalPageMode] = useState<PageMode>(
    externalPageMode ?? 'quickstart',
  );
  const pageMode = internalPageMode;
  const setPageMode = (mode: PageMode) => {
    setInternalPageMode(mode);
    onPageModeChange?.(mode);
  };
  // Sync external nav (sidebar) selection into internal page mode.
  useEffect(() => {
    if (externalPageMode && externalPageMode !== internalPageMode) {
      setInternalPageMode(externalPageMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPageMode]);
  // When entering the publish tab, preselect the agent passed from create/list,
  // or reset to "no agent selected" so the user can pick from the dropdown.
  useEffect(() => {
    if (externalPageMode !== 'publish') {
      return;
    }
    if (externalPublishAgentId) {
      void loadAgentForPublish(externalPublishAgentId);
    } else {
      setEditingId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPageMode, externalPublishAgentId]);
  const [selectedTemplate, setSelectedTemplate] = useState<AgentTemplate | null>(null);
  const [configTab, setConfigTab] = useState<'yaml' | 'json'>('yaml');
  const [templateSearch, setTemplateSearch] = useState('');
  const [agentDescription, setAgentDescription] = useState('');
  const [isChatComposing, setIsChatComposing] = useState(false);
  const [draftSeedDescription, setDraftSeedDescription] = useState('');
  const [draftMessages, setDraftMessages] = useState<AgentFactoryDraftMessage[]>([]);
  const [draftSuggestions, setDraftSuggestions] = useState<AgentFactoryGeneratedConfig | null>(
    null,
  );
  const [generatingConfig, setGeneratingConfig] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [persona, setPersona] = useState('');
  const [systemPromptMode, setSystemPromptMode] = useState<SystemPromptMode>(
    DEFAULT_SYSTEM_PROMPT_MODE,
  );
  const [avatarUrl, setAvatarUrl] = useState('');
  const [agentType, setAgentType] = useState<string>('general');
  const [workspaceId, setWorkspaceId] = useState('');
  const [boundWorkspaceId, setBoundWorkspaceId] = useState('');
  const [modelKey, setModelKey] = useState('');
  const autoModelKeyRef = useRef(true);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [longRunning, setLongRunning] = useState(false);
  const [savingAction, setSavingAction] = useState<'save' | 'publish' | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [availableSkills, setAvailableSkills] = useState<SkillInfo[]>([]);
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);
  const [knowledgeSources, setKnowledgeSources] = useState<KnowledgeSource[]>([]);
  const [knowledgeBaseProjects, setKnowledgeBaseProjects] = useState<ProjectWithWorkspacesData[]>(
    [],
  );
  const [selectedKnowledgeBaseProjectIds, setSelectedKnowledgeBaseProjectIds] = useState<
    number[]
  >([]);
  const [ksType, setKsType] = useState<'text' | 'link'>('text');
  const [ksTitle, setKsTitle] = useState('');
  const [ksContent, setKsContent] = useState('');
  const [ksLinkUrl, setKsLinkUrl] = useState('');
  const [addingKs, setAddingKs] = useState(false);
  const [publishChannels, setPublishChannels] = useState<PublishChannel[]>([]);
  const [settingDefaultChannelId, setSettingDefaultChannelId] = useState<number | null>(null);
  const [startingAgentSessionId, setStartingAgentSessionId] = useState<number | null>(null);
  const selectedAvailableSkills = useMemo(
    () => filterSkillsByAvailability(selectedSkills, availableSkills),
    [availableSkills, selectedSkills],
  );

  const { api } = useAgentFactoryApi();
  const projects = appController.projects;
  const selectableAgentModels = useMemo(
    () => appController.agentModels.filter(isAgentFactorySelectableModel),
    [appController.agentModels],
  );
  const defaultModelKey = useMemo(
    () => resolveDefaultAgentFactoryModelKey(selectableAgentModels),
    [selectableAgentModels],
  );
  const modelOptions = useMemo(() => {
    const options = selectableAgentModels.map(model => ({
      key: model.key,
      label: model.label || model.key,
    }));
    const selectedKey = modelKey.trim();
    if (selectedKey && !options.some(option => option.key === selectedKey)) {
      return [{ key: selectedKey, label: `${selectedKey} (${t`unavailable`})` }, ...options];
    }
    return options;
  }, [modelKey, selectableAgentModels]);

  const setAutoModelKey = useCallback(() => {
    autoModelKeyRef.current = true;
    setModelKey(defaultModelKey);
  }, [defaultModelKey]);

  const setConfiguredModelKey = useCallback(
    (value: string | null | undefined) => {
      const normalized = value?.trim() || '';
      autoModelKeyRef.current = !normalized;
      setModelKey(normalized || defaultModelKey);
    },
    [defaultModelKey],
  );

  useEffect(() => {
    void appController.refreshAgentModelsForSelector().catch(error => {
      console.error('Failed to refresh agent models for agent factory:', error);
    });
  }, []);

  useEffect(() => {
    if (defaultModelKey && (autoModelKeyRef.current || !modelKey) && modelKey !== defaultModelKey) {
      autoModelKeyRef.current = true;
      setModelKey(defaultModelKey);
    }
  }, [defaultModelKey, modelKey]);

  const resolveProjectIdForWorkspace = useCallback(
    (targetWorkspaceId: string): number => {
      const trimmed = targetWorkspaceId.trim();
      if (!trimmed) return 0;
      for (const project of projects) {
        if (project.workspaces.some(workspace => workspace.id === trimmed)) {
          return project.id;
        }
      }
      return 0;
    },
    [projects],
  );

  const resolveAgentSessionBinding = useCallback(
    (agent: AgentSessionTarget) => {
      const trimmedWorkspaceId = agent.workspace_id?.trim();
      if (trimmedWorkspaceId) {
        for (const project of projects) {
          const workspace = project.workspaces.find(item => item.id === trimmedWorkspaceId);
          if (workspace) {
            return { project, workspace };
          }
        }
      }
      if (agent.project_id) {
        const project = projects.find(item => item.id === agent.project_id);
        const workspace = project?.workspaces[0];
        if (project && workspace) {
          return { project, workspace };
        }
      }
      return null;
    },
    [projects],
  );

  const allWorkspaceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const project of projects) {
      for (const workspace of project.workspaces) {
        if (workspace.id) ids.add(workspace.id);
      }
    }
    return ids;
  }, [projects]);
  const boundWorkspaceMissing =
    boundWorkspaceId.trim().length > 0 &&
    !allWorkspaceIds.has(boundWorkspaceId.trim()) &&
    projects.length > 0;

  const applyGeneratedConfig = useCallback(
    (config: AgentFactoryGeneratedConfig | null | undefined, fallbackDescription: string) => {
      if (config?.ready_to_generate === false) {
        setDraftSuggestions(config);
        return;
      }
      setName(config?.name || '');
      setDescription(config?.description || fallbackDescription);
      setPersona(config?.persona || '');
      setSystemPromptMode(normalizeSystemPromptMode(config?.system_prompt_mode));
      setAgentType(config?.agent_type || 'general');
      if (config?.model_key !== undefined) {
        setConfiguredModelKey(config.model_key);
      } else if (!modelKey) {
        setAutoModelKey();
      }
      setLongRunning(config?.long_running || false);
      setDraftSuggestions(config || null);
      setSaveState('unsaved');
    },
    [modelKey, setAutoModelKey, setConfiguredModelKey],
  );

  const resetDraftState = useCallback(() => {
    setDraftSeedDescription('');
    setDraftMessages([]);
    setDraftSuggestions(null);
  }, []);

  const buildCurrentDraftConfig = useCallback(
    (): AgentFactoryGeneratedConfig => ({
      ...draftSuggestions,
      name,
      description,
      agent_type: agentType,
      model_key: modelKey,
      persona,
      system_prompt_mode: systemPromptMode,
      skills: selectedAvailableSkills,
      long_running: longRunning,
    }),
    [
      agentType,
      description,
      draftSuggestions,
      longRunning,
      modelKey,
      name,
      persona,
      selectedAvailableSkills,
      systemPromptMode,
    ],
  );

  const markUnsaved = useCallback(() => {
    setSaveState(previous => (previous === 'saving' ? previous : 'unsaved'));
  }, []);

  const updateName = useCallback(
    (value: string) => {
      setName(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateDescription = useCallback(
    (value: string) => {
      setDescription(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updatePersona = useCallback(
    (value: string) => {
      setPersona(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateSystemPromptMode = useCallback(
    (value: SystemPromptMode) => {
      setSystemPromptMode(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateAvatarUrl = useCallback(
    (value: string) => {
      setAvatarUrl(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateAgentType = useCallback(
    (value: string) => {
      setAgentType(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateWorkspaceId = useCallback(
    (value: string) => {
      setWorkspaceId(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateModelKey = useCallback(
    (value: string) => {
      autoModelKeyRef.current = false;
      setModelKey(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const updateLongRunning = useCallback(
    (value: boolean) => {
      setLongRunning(value);
      markUnsaved();
    },
    [markUnsaved],
  );

  const fetchAgents = useCallback(async () => {
    try {
      setLoading(true);
      const json = await api<Agent[]>('/agents');
      const rawAgents = (json?.data || []) as Agent[];
      setAgents(rawAgents.filter(agent => agent.template_id !== SRE_TEMPLATE_ID));
    } catch (error) {
      console.error('Failed to fetch agents:', error);
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadSkills = useCallback(async () => {
    try {
      const result = await ipcService.skills.getSkills();
      setAvailableSkills(
        (result || []).map(skill => ({ name: skill.name, description: skill.description })),
      );
    } catch {
      setAvailableSkills([]);
    }
  }, []);

  const loadTemplates = useCallback(async () => {
    try {
      const result = await api<AgentTemplate[]>('/templates');
      setTemplates(
        ((result?.data || []) as AgentTemplate[]).filter(
          template => template.id !== SRE_TEMPLATE_ID,
        ),
      );
    } catch {
      setTemplates([]);
    }
  }, [api]);

  const loadKnowledgeBases = useCallback(async () => {
    try {
      const result = await ipcService.projects.getAllWithWorkspaces(
        appController.user.userId ?? '',
      );
      setKnowledgeBaseProjects(result.filter(isKnowledgeBaseProject));
    } catch {
      setKnowledgeBaseProjects([]);
    }
  }, []);

  useEffect(() => {
    void fetchAgents();
    void loadSkills();
    void loadTemplates();
    void loadKnowledgeBases();
  }, [fetchAgents, loadSkills, loadTemplates, loadKnowledgeBases]);

  const filteredTemplates = useMemo(() => {
    if (!templateSearch) return templates;
    const query = templateSearch.toLowerCase();
    return templates.filter(
      template =>
        template.name.toLowerCase().includes(query) ||
        template.description.toLowerCase().includes(query),
    );
  }, [templateSearch, templates]);

  const handleUseTemplate = (template: AgentTemplate) => {
    resetDraftState();
    setSelectedTemplate(template);
    setSelectedTemplateId(template.id);
    setName(template.name || '');
    setDescription(template.default_description || '');
    setPersona(template.default_persona || '');
    setSystemPromptMode(DEFAULT_SYSTEM_PROMPT_MODE);
    setAgentType(template.default_agent_type || 'general');
    setAutoModelKey();
    setSelectedSkills(filterSkillsByAvailability(template.default_skills || [], availableSkills));
    setLongRunning(!!template.default_long_running);
    setAvatarUrl('');
    setWorkspaceId('');
    setBoundWorkspaceId('');
    setEditingId(null);
    setKnowledgeSources([]);
    setSelectedKnowledgeBaseProjectIds([]);
    setPublishChannels([]);
    setSaveState('unsaved');
    setDraftSeedDescription(
      template.description || template.default_description || template.name || '',
    );
    setDraftMessages([
      {
        role: 'assistant',
        content: t`Template applied. You can keep chatting to customize this agent.`,
      },
    ]);
    setPageMode('quickstart');
  };

  const handleDescribeAgent = async (feedback?: string) => {
    const isRefine = !!feedback;
    const value = (isRefine ? draftSeedDescription : agentDescription).trim();
    const feedbackValue = feedback?.trim() || '';
    if (!value) return;
    if (isRefine && !feedbackValue) return;

    try {
      setGeneratingConfig(true);
      const json = await api<AgentFactoryGeneratedConfig>('/generate-config', {
        method: 'POST',
        body: JSON.stringify({
          description: value,
          ...(isRefine
            ? {
                current_config: buildCurrentDraftConfig(),
                user_feedback: feedbackValue,
              }
            : {}),
        }),
      });
      const config = json?.data;
      applyGeneratedConfig(config, value);
      if (!isRefine) {
        setAvatarUrl('');
        setWorkspaceId('');
        setBoundWorkspaceId('');
        setSelectedTemplateId('');
        setEditingId(null);
        setKnowledgeSources([]);
        setSelectedKnowledgeBaseProjectIds([]);
        setPublishChannels([]);
        setSaveState('unsaved');
      }
      setDraftSeedDescription(value);
      setDraftMessages(previous => [
        ...previous,
        { role: 'user', content: isRefine ? feedbackValue : value },
        { role: 'assistant', content: buildDraftMessage(config || {}) },
      ]);
      setAgentDescription('');
      setPageMode('quickstart');
    } catch (error) {
      console.error('Failed to generate agent config:', error);
      if (!isRefine) {
        applyGeneratedConfig(null, value);
        setAvatarUrl('');
        setWorkspaceId('');
        setBoundWorkspaceId('');
        setAutoModelKey();
        setSelectedTemplateId('');
        setEditingId(null);
        setKnowledgeSources([]);
        setSelectedKnowledgeBaseProjectIds([]);
        setPublishChannels([]);
        setSaveState('unsaved');
        setDraftSeedDescription(value);
        setDraftMessages([
          { role: 'user', content: value },
          {
            role: 'assistant',
            content: t`Failed to generate config, using description as fallback`,
          },
        ]);
        setAgentDescription('');
        setPageMode('quickstart');
      }
      toastController.error({
        title: isRefine
          ? t`Failed to refine config`
          : t`Failed to generate config, using description as fallback`,
      });
    } finally {
      setGeneratingConfig(false);
    }
  };

  const handleCreateBlank = () => {
    resetDraftState();
    setName('');
    setDescription('');
    setPersona('');
    setSystemPromptMode(DEFAULT_SYSTEM_PROMPT_MODE);
    setAvatarUrl('');
    setAgentType('general');
    setAutoModelKey();
    setWorkspaceId('');
    setBoundWorkspaceId('');
    setSelectedSkills([]);
    setLongRunning(false);
    setSelectedTemplateId('');
    setEditingId(null);
    setKnowledgeSources([]);
    setSelectedKnowledgeBaseProjectIds([]);
    setPublishChannels([]);
    setSaveState('unsaved');
    setPageMode('quickstart');
  };

  const loadAgentIntoDraft = useCallback(
    async (agentId: number) => {
      const json = await api<AgentDetail>(`/agents/${agentId}`);
      const detail = json?.data;
      if (!detail) {
        throw new Error('Agent detail missing');
      }
      setEditingId(agentId);
      resetDraftState();
      setName(detail.name);
      setDescription(detail.description);
      setPersona(detail.persona);
      setSystemPromptMode(normalizeSystemPromptMode(detail.system_prompt_mode));
      setAvatarUrl(detail.avatar_url);
      setAgentType(detail.agent_type || 'general');
      setWorkspaceId(detail.workspace_id);
      setBoundWorkspaceId(detail.workspace_id);
      setConfiguredModelKey(detail.model_key);
      setSelectedSkills(parseSkills(detail.skills));
      setLongRunning(detail.long_running ?? false);
      setSelectedTemplateId('');
      setKnowledgeSources(detail.knowledge_sources || []);
      setSelectedKnowledgeBaseProjectIds(
        (detail.knowledge_bases || [])
          .filter(binding => binding.enabled !== false)
          .map(binding => binding.knowledge_project_id || binding.project_id)
          .filter(projectId => projectId > 0),
      );
      setPublishChannels(detail.publish_channels || []);
      setSaveState('saved');
    },
    [api, resetDraftState, setConfiguredModelKey],
  );

  const handleEditAgent = useCallback(
    async (agentId: number) => {
      try {
        setLoading(true);
        await loadAgentIntoDraft(agentId);
        setPageMode('edit-agent');
      } catch (error) {
        toastController.error({ title: t`Failed to load agent details`, error });
      } finally {
        setLoading(false);
      }
    },
    [loadAgentIntoDraft],
  );

  /** Load an agent for the publish page without leaving publish mode. */
  const loadAgentForPublish = useCallback(
    async (agentId: number) => {
      try {
        setLoading(true);
        await loadAgentIntoDraft(agentId);
      } catch (error) {
        toastController.error({ title: t`Failed to load agent details`, error });
      } finally {
        setLoading(false);
      }
    },
    [loadAgentIntoDraft],
  );

  const validateConfig = (options?: { allowNoSkills?: boolean }) => {
    if (!name.trim()) {
      toastController.error({ title: t`Name is required` });
      return false;
    }
    if (!description.trim()) {
      toastController.error({ title: t`Description is required` });
      return false;
    }
    if (!persona.trim()) {
      toastController.error({ title: t`System prompt is required` });
      return false;
    }
    if (!workspaceId.trim()) {
      toastController.error({ title: t`Workspace binding is required` });
      return false;
    }
    if (!options?.allowNoSkills && selectedAvailableSkills.length === 0) {
      toastController.info({
        title: t`No skills selected. This agent will use general reasoning only.`,
      });
    }
    return true;
  };

  const handleSave = async (options?: { publishAfterSave?: boolean }) => {
    if (!validateConfig()) return;
    const action = options?.publishAfterSave ? 'publish' : 'save';

    try {
      setSavingAction(action);
      setSaveState('saving');
      let savedAgentId = editingId;
      const skillsForSave = selectedAvailableSkills;
      const body = {
        name: name.trim(),
        description: description.trim(),
        persona: persona.trim(),
        system_prompt_mode: systemPromptMode,
        avatar_url: avatarUrl.trim(),
        agent_type: agentType,
        model_key: modelKey.trim(),
        skills: JSON.stringify(skillsForSave),
        long_running: longRunning,
        project_id: resolveProjectIdForWorkspace(workspaceId),
        workspace_id: workspaceId,
        knowledge_bases: serializeKnowledgeBaseBindings(selectedKnowledgeBaseProjectIds),
        ...(!editingId
          ? {
              template_id: selectedTemplateId || undefined,
              knowledge_sources: serializeKnowledgeSources(knowledgeSources),
            }
          : {}),
      };

      if (editingId) {
        await api(`/agents/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        toastController.success({ title: t`Agent updated` });
      } else {
        const json = await api<{ id?: number }>('/agents', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        const newId = json?.data?.id;
        if (newId) {
          savedAgentId = newId;
          setEditingId(newId);
          const detailJson = await api<AgentDetail>(`/agents/${newId}`);
          setBoundWorkspaceId(detailJson?.data?.workspace_id || workspaceId.trim());
          setKnowledgeSources(detailJson?.data?.knowledge_sources || []);
          setSelectedKnowledgeBaseProjectIds(
            (detailJson?.data?.knowledge_bases || [])
              .filter(binding => binding.enabled !== false)
              .map(binding => binding.knowledge_project_id || binding.project_id)
              .filter(projectId => projectId > 0),
          );
        }
        toastController.success({ title: t`Agent created` });
      }

      await fetchAgents();
      setSelectedSkills(skillsForSave);
      setSaveState('saved');
      if (options?.publishAfterSave) {
        goPublish(savedAgentId ?? null);
      }
    } catch (error) {
      setSaveState('error');
      toastController.error({ title: t`Failed to save agent`, error });
    } finally {
      setSavingAction(null);
    }
  };

  const handlePublish = () => {
    if (!validateConfig({ allowNoSkills: true })) return;
    if (!editingId || saveState === 'unsaved' || saveState === 'error') {
      void handleSave({ publishAfterSave: true });
      return;
    }
    goPublish(editingId);
  };

  const handleStartAgentSession = useCallback(
    async (agent: AgentSessionTarget) => {
      const binding = resolveAgentSessionBinding(agent);
      if (!binding) {
        toastController.error({ title: t`Bound workspace not found` });
        return;
      }
      try {
        setStartingAgentSessionId(agent.id);
        const session = await binding.workspace.createSession({
          initialStatus: 'completed',
          agentFactoryAgent: {
            id: agent.id,
            name: agent.name,
            avatarUrl: agent.avatar_url || null,
          },
        });
        const agentModelKey = agent.model_key?.trim();
        if (agentModelKey) {
          session.chatboxData.setAgentModel(agentModelKey);
          session.chatboxData.setUserConfiged();
        }
        await appController.selectProject(binding.project.id);
        binding.project.selectSession(session.id);
        openProjectTaskFromSettings(
          {
            projectId: binding.project.id,
            taskId: session.id,
            workspaceId: binding.workspace.id,
          },
          startChatWorkbenchModel,
        );
      } catch (error) {
        toastController.error({ title: t`Failed to start conversation`, error });
      } finally {
        setStartingAgentSessionId(null);
      }
    },
    [resolveAgentSessionBinding, startChatWorkbenchModel],
  );

  const handleStartCurrentAgentSession = useCallback(() => {
    if (!editingId) return;
    if (saveState === 'unsaved' || saveState === 'error') {
      toastController.info({ title: t`Save changes before starting a chat` });
      return;
    }
    void handleStartAgentSession({
      id: editingId,
      name,
      avatar_url: avatarUrl,
      project_id: resolveProjectIdForWorkspace(workspaceId),
      workspace_id: workspaceId,
      model_key: modelKey,
    });
  }, [
    avatarUrl,
    editingId,
    handleStartAgentSession,
    modelKey,
    name,
    resolveProjectIdForWorkspace,
    saveState,
    workspaceId,
  ]);

  const handleDelete = async (agentId: number) => {
    if (!window.confirm(t`Delete this agent? This can’t be undone.`)) return;

    try {
      await api(`/agents/${agentId}`, { method: 'DELETE' });
      toastController.success({ title: t`Agent deleted` });
      await fetchAgents();
      if (pageMode === 'edit-agent' && editingId === agentId) {
        setPage('agents');
      }
    } catch (error) {
      toastController.error({ title: t`Failed to delete agent`, error });
    }
  };

  const refreshPublishChannelsForAgent = useCallback(
    async (agentId: number) => {
      const json = await api<PublishChannel[]>(`/agents/${agentId}/publish-channels`);
      setPublishChannels((json?.data || []) as PublishChannel[]);
    },
    [api],
  );

  const handleSetDefaultPublishChannel = useCallback(
    async (channel: PublishChannel) => {
      const agentId = editingId ?? channel.agent_id;
      if (!agentId) return;
      try {
        setSettingDefaultChannelId(channel.id);
        await api(`/agents/${agentId}/publish-channels/${channel.id}/default`, {
          method: 'POST',
        });
        await refreshPublishChannelsForAgent(agentId);
        toastController.success({ title: t`Default channel updated` });
      } catch (error) {
        toastController.error({ title: t`Failed to update the default channel`, error });
      } finally {
        setSettingDefaultChannelId(null);
      }
    },
    [api, editingId, refreshPublishChannelsForAgent],
  );

  const handleAddKnowledgeSource = async () => {
    const nextSource = createKnowledgeSourceDraft({
      type: ksType,
      title: ksTitle,
      content: ksContent,
      linkUrl: ksLinkUrl,
      agentId: editingId,
    });

    if (!editingId) {
      setKnowledgeSources(previous => [nextSource, ...previous]);
      markUnsaved();
      setKsTitle('');
      setKsContent('');
      setKsLinkUrl('');
      toastController.success({ title: t`Knowledge source added` });
      return;
    }

    try {
      setAddingKs(true);
      await api(`/agents/${editingId}/knowledge-sources`, {
        method: 'POST',
        body: JSON.stringify(serializeKnowledgeSources([nextSource])[0]),
      });
      const json = await api<KnowledgeSource[]>(`/agents/${editingId}/knowledge-sources`);
      setKnowledgeSources((json?.data || []) as KnowledgeSource[]);
      setSaveState('saved');
      setKsTitle('');
      setKsContent('');
      setKsLinkUrl('');
      toastController.success({ title: t`Knowledge source added` });
    } catch (error) {
      toastController.error({ title: t`Failed to add knowledge source`, error });
    } finally {
      setAddingKs(false);
    }
  };

  const handleDeleteKnowledgeSource = async (knowledgeSourceId: number) => {
    if (!editingId || knowledgeSourceId <= 0) {
      setKnowledgeSources(previous => previous.filter(source => source.id !== knowledgeSourceId));
      markUnsaved();
      return;
    }

    try {
      await api(`/agents/${editingId}/knowledge-sources/${knowledgeSourceId}`, {
        method: 'DELETE',
      });
      setKnowledgeSources(previous => previous.filter(source => source.id !== knowledgeSourceId));
      setSaveState('saved');
    } catch (error) {
      toastController.error({ title: t`Failed to delete knowledge source`, error });
    }
  };

  const toggleSkill = (skillName: string) => {
    setSelectedSkills(previous =>
      previous.includes(skillName)
        ? previous.filter(skill => skill !== skillName)
        : [...previous, skillName],
    );
    markUnsaved();
  };

  const toggleKnowledgeBase = (projectId: number) => {
    setSelectedKnowledgeBaseProjectIds(previous =>
      previous.includes(projectId)
        ? previous.filter(existing => existing !== projectId)
        : [...previous, projectId],
    );
    markUnsaved();
  };

  const handleCopyConfig = (value: string) => {
    navigator.clipboard.writeText(value).then(
      () => toastController.success({ title: t`Copied` }),
      error => toastController.error({ title: t`Failed to copy`, error }),
    );
  };

  const quickstartConfigJson = JSON.stringify(buildCurrentDraftConfig(), null, 2);
  const renderKnowledgeBaseSection = () => (
    <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-knowledge-bases-no-knowledge'>
      <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
        <Trans>Knowledge bases</Trans>
      </h3>
      {knowledgeBaseProjects.length > 0 ? (
        <div className='flex flex-col gap-2 max-h-40 overflow-y-auto p-2 rounded-lg border border-default-200'>
          {knowledgeBaseProjects.map(project => (
            <label
              key={project.id}
              className='flex items-start gap-2 cursor-pointer hover:bg-default-50 rounded p-1.5 transition-colors'
             data-testid={`agent-factory-section-label-${project.id}`}>
              <Checkbox
                size='sm'
                isSelected={selectedKnowledgeBaseProjectIds.includes(project.id)}
                onValueChange={() => toggleKnowledgeBase(project.id)}
              />
              <div className='flex min-w-0 flex-col'>
                <span className='truncate text-sm font-medium'>{project.name}</span>
                {project.settings?.knowledgeBase?.description ? (
                  <span className='truncate text-xs text-default-400'>
                    {project.settings.knowledgeBase.description}
                  </span>
                ) : null}
              </div>
            </label>
          ))}
        </div>
      ) : (
        <p className='text-xs text-default-400'>
          <Trans>No knowledge bases available.</Trans>
        </p>
      )}
    </section>
  );
  const hasQuickstartDraft = !!(
    saveState === 'unsaved' ||
    name ||
    description ||
    persona ||
    selectedAvailableSkills.length ||
    draftSeedDescription
  );

  const handleSendDraftChat = () => {
    const value = agentDescription.trim();
    if (!value) return;
    if (draftSeedDescription) {
      void handleDescribeAgent(value);
      return;
    }
    void handleDescribeAgent();
  };

  if (pageMode === 'quickstart') {
    return (
      <div className='flex flex-col pb-6'>
        <div
          className='grid gap-5'
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))' }}
        >
          <div
            className='min-w-0 min-h-0 flex flex-col rounded-2xl border border-default-200 bg-content1 overflow-hidden'
            style={{ minHeight: 360 }}
          >
            <div className='px-4 py-3 border-b border-default-200'>
              <div className='text-sm font-semibold text-foreground'>
                <Trans>Create with chat</Trans>
              </div>
              <div className='text-xs text-default-500 mt-0.5'>
                <Trans>Describe, clarify, and iterate. The config updates on the right.</Trans>
              </div>
            </div>
            <div className='flex-1 min-h-0 overflow-y-auto p-4'>
              {draftMessages.length === 0 ? (
                <div className='h-full flex flex-col items-center justify-center text-center gap-2 px-4'>
                  <div className='w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-100 to-primary-50 flex items-center justify-center mb-2 shrink-0'>
                    <Bot className='w-7 h-7 text-primary-500' />
                  </div>
                  <h2 className='text-base font-semibold leading-tight text-foreground'>
                    <Trans>What do you want to build?</Trans>
                  </h2>
                  <p className='text-sm leading-snug text-default-500 max-w-sm'>
                    <Trans>Start from a prompt, then keep chatting to optimize this agent.</Trans>
                  </p>
                  <Button
                    size='sm'
                    variant='bordered'
                    className='mt-2'
                    onPress={handleCreateBlank}
                    startContent={<Plus className='w-3.5 h-3.5' />}
                  >
                    <Trans>Blank agent config</Trans>
                  </Button>
                </div>
              ) : (
                <div className='flex flex-col gap-3'>
                  {draftMessages.map((message, index) => (
                    <AgentFactoryChatMessage key={`${message.role}-${index}`} message={message} />
                  ))}
                </div>
              )}
            </div>
            <div className='p-3 border-t border-default-200'>
              <div className='relative'>
                <Textarea
                  value={agentDescription}
                  onValueChange={setAgentDescription}
                  placeholder={
                    draftSeedDescription
                      ? t`Ask for changes, e.g. make it safer before creating issues…`
                      : t`Describe your agent…`
                  }
                  minRows={1}
                  maxRows={4}
                  classNames={{ inputWrapper: 'pr-10' }}
                  onCompositionStart={() => setIsChatComposing(true)}
                  onCompositionEnd={() => setIsChatComposing(false)}
                  onKeyDown={event => {
                    const nativeEvent = event.nativeEvent as KeyboardEvent;
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !generatingConfig &&
                      !isChatComposing &&
                      !nativeEvent.isComposing &&
                      nativeEvent.keyCode !== 229
                    ) {
                      event.preventDefault();
                      handleSendDraftChat();
                    }
                  }}
                />
                <button
                  className='absolute right-2 bottom-2 w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-white hover:bg-primary-600 transition-colors disabled:opacity-40'
                  disabled={!agentDescription.trim() || generatingConfig}
                  onClick={handleSendDraftChat}
                 data-testid='agent-factory-section-button-2'>
                  {generatingConfig ? (
                    <Spinner size='sm' color='white' />
                  ) : (
                    <ArrowUp className='w-4 h-4' />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div
            className='min-w-0 min-h-0 flex flex-col rounded-2xl border border-default-200 bg-content1 overflow-hidden'
            style={{ minHeight: 360 }}
          >
            <div className='px-4 py-3 border-b border-default-200 flex items-center gap-2'>
              <div className='min-w-0 flex-1'>
                <div className='text-sm font-semibold text-foreground'>
                  <Trans>Agent config</Trans>
                </div>
                <div className='text-xs text-default-500 mt-0.5'>
                  <Trans>Edit the live config generated from the conversation.</Trans>
                </div>
              </div>
              <span
                className={`text-[11px] px-2 py-1 rounded-full ${
                  saveState === 'saved'
                    ? 'bg-success-100 text-success-700'
                    : saveState === 'error'
                      ? 'bg-danger-100 text-danger-700'
                      : saveState === 'saving'
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-default-100 text-default-500'
                }`}
              >
                {getSaveStateLabel(saveState)}
              </span>
            </div>
            <div className='flex-1 min-h-0 overflow-y-auto p-4'>
              {hasQuickstartDraft ? (
                <div className='flex flex-col gap-5'>
                  <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-profile-system-prompt'>
                    <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                      <Trans>Profile</Trans>
                    </h3>
                    <Input
                      label={t`Name`}
                      value={name}
                      onValueChange={updateName}
                      placeholder={t`Agent name`}
                    />
                    <Input
                      label={t`Avatar URL`}
                      value={avatarUrl}
                      onValueChange={updateAvatarUrl}
                      placeholder='https://...'
                    />
                    <AgentFactoryModelSelect
                      value={modelKey}
                      options={modelOptions}
                      onChange={updateModelKey}
                    />
                    <Textarea
                      label={t`Description`}
                      value={description}
                      onValueChange={updateDescription}
                      placeholder={t`What does this agent do?`}
                      minRows={2}
                      maxRows={4}
                    />
                    <div className='flex flex-col gap-2'>
                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <span className='text-sm font-medium text-default-700'>
                          <Trans>System prompt</Trans>
                        </span>
                        <SystemPromptModeToggle
                          value={systemPromptMode}
                          onChange={updateSystemPromptMode}
                        />
                      </div>
                      <Textarea
                        aria-label={t`System prompt`}
                        value={persona}
                        onValueChange={updatePersona}
                        placeholder={t`System prompt / persona instructions`}
                        minRows={4}
                        maxRows={10}
                      />
                    </div>
                  </section>

                  <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-workspace-binding-the-previous'>
                    <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                      <Trans>Workspace binding</Trans>
                    </h3>
                    <WorkspaceBindingPicker
                      projects={projects}
                      workspaceId={workspaceId}
                      boundWorkspaceId={boundWorkspaceId}
                      boundWorkspaceMissing={boundWorkspaceMissing}
                      onWorkspaceChange={updateWorkspaceId}
                      idPrefix='workspace-binding-main-'
                    />
                    {boundWorkspaceMissing ? (
                      <p className='text-xs text-warning-500'>
                        <Trans>
                          The previously bound workspace no longer exists. Please pick a different
                          one.
                        </Trans>
                      </p>
                    ) : null}
                  </section>

                  {renderKnowledgeBaseSection()}

                  <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-skills-no-skills-available'>
                    <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                      <Trans>Skills</Trans>
                    </h3>
                    {availableSkills.length > 0 ? (
                      <div className='flex flex-col gap-2 max-h-48 overflow-y-auto p-2 rounded-lg border border-default-200'>
                        {availableSkills.map(skill => (
                          <label
                            key={skill.name}
                            className='flex items-start gap-2 cursor-pointer hover:bg-default-50 rounded p-1.5 transition-colors'
                           data-testid={`agent-factory-section-label-skill-${skill.name}`}>
                            <Checkbox
                              size='sm'
                              isSelected={selectedSkills.includes(skill.name)}
                              onValueChange={() => toggleSkill(skill.name)}
                            />
                            <div className='flex flex-col'>
                              <span className='text-sm font-medium'>{skill.name}</span>
                              {skill.description && (
                                <span className='text-xs text-default-400'>
                                  {skill.description}
                                </span>
                              )}
                            </div>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className='text-xs text-default-400'>
                        <Trans>No skills available.</Trans>
                      </p>
                    )}
                    {selectedAvailableSkills.length > 0 && (
                      <div className='flex flex-wrap gap-1.5'>
                        {selectedAvailableSkills.map(skill => (
                          <span
                            key={skill}
                            className='text-xs px-2 py-0.5 rounded-full bg-primary-100 text-primary-700'
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  {(draftSuggestions?.recommended_capabilities?.length ||
                    draftSuggestions?.recommended_triggers?.length) && (
                    <div className='flex flex-col gap-2 rounded-lg bg-default-50 border border-default-200 p-3 text-xs'>
                      {draftSuggestions?.recommended_capabilities?.length && (
                        <div>
                          <span className='font-medium text-default-600'>
                            <Trans>Recommended capabilities</Trans>:
                          </span>{' '}
                          <span className='text-default-500'>
                            {draftSuggestions.recommended_capabilities.join(', ')}
                          </span>
                        </div>
                      )}
                      {draftSuggestions?.recommended_triggers?.length && (
                        <div>
                          <span className='font-medium text-default-600'>
                            <Trans>Recommended triggers</Trans>:
                          </span>{' '}
                          <span className='text-default-500'>
                            {draftSuggestions.recommended_triggers.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <details className='rounded-lg border border-default-200 bg-default-50'>
                    <summary className='cursor-pointer px-3 py-2 text-xs font-medium text-default-600'>
                      JSON
                    </summary>
                    <pre className='px-3 pb-3 text-xs font-mono text-default-600 whitespace-pre-wrap overflow-auto'>
                      {quickstartConfigJson}
                    </pre>
                  </details>
                </div>
              ) : (
                <div className='h-full flex flex-col items-center justify-center text-center text-default-400'>
                  <FileText className='w-10 h-10 mb-3 opacity-40' />
                  <div className='text-sm font-medium text-default-500'>
                    <Trans>No config yet</Trans>
                  </div>
                  <div className='text-xs mt-1 max-w-xs'>
                    <Trans>
                      Send a message on the left to generate a live agent config preview.
                    </Trans>
                  </div>
                </div>
              )}
            </div>
            {hasQuickstartDraft && (
              <div className='shrink-0 px-4 py-3 bg-content1 border-t border-default-200 flex gap-2'>
                <Button
                  color='primary'
                  size='sm'
                  isLoading={savingAction === 'publish'}
                  isDisabled={!name.trim() || savingAction !== null}
                  onPress={handlePublish}
                >
                  Publish
                </Button>
                <Button
                  variant='flat'
                  size='sm'
                  isLoading={savingAction === 'save'}
                  isDisabled={!name.trim() || savingAction !== null}
                  onPress={() => void handleSave()}
                >
                  Save
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className='mt-5 shrink-0'>
          <div className='flex items-center gap-3 mb-3'>
            <h3 className='text-base font-semibold text-foreground'>
              <Trans>Browse templates</Trans>
            </h3>
            <div className='flex-1' />
            <div className='w-72'>
              <Input
                value={templateSearch}
                onValueChange={setTemplateSearch}
                placeholder={t`Search templates`}
                startContent={<Search className='w-3.5 h-3.5 text-default-400' />}
              />
            </div>
          </div>
          <div className='overflow-x-auto pb-1'>
            <div className='grid grid-flow-col auto-cols-[minmax(180px,1fr)] grid-rows-1 gap-3'>
              {filteredTemplates.map(template => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  onClick={() => handleUseTemplate(template)}
                />
              ))}
            </div>
            {filteredTemplates.length === 0 && (
              <div className='flex items-center justify-center py-6 text-default-400 rounded-xl border border-dashed border-default-300'>
                <Search className='w-5 h-5 mr-2 opacity-40' />
                <p className='text-sm'>
                  <Trans>No templates</Trans>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (pageMode === 'template-detail') {
    const templateYaml = `name: ${selectedTemplate?.name || ''}
description: ${selectedTemplate?.description || ''}
default_agent_type: ${selectedTemplate?.default_agent_type || 'general'}
default_persona: |-
  ${(selectedTemplate?.default_persona || '').replace(/\n/g, '\n  ')}
default_skills: ${JSON.stringify(selectedTemplate?.default_skills || [])}
default_long_running: ${selectedTemplate?.default_long_running || false}`;

    const templateJson = JSON.stringify(
      {
        name: selectedTemplate?.name,
        description: selectedTemplate?.description,
        default_agent_type: selectedTemplate?.default_agent_type,
        default_persona: selectedTemplate?.default_persona,
        default_skills: selectedTemplate?.default_skills,
        default_long_running: selectedTemplate?.default_long_running,
      },
      null,
      2,
    );

    return (
      <div className='flex flex-col h-full'>
        <div className='flex items-center justify-between mb-6'>
          <div className='flex items-center gap-3'>
            <button
              className='p-1 rounded hover:bg-default-100 transition-colors'
              onClick={() => setPageMode('quickstart')}
             data-testid='agent-factory-section-button-3'>
              <ArrowLeft className='w-4 h-4 text-default-500' />
            </button>
            <h2 className='text-lg font-semibold text-foreground'>
              {selectedTemplate?.name || ''}
            </h2>
            <span className='text-xs px-2 py-0.5 rounded-full bg-default-100 text-default-500 font-medium'>
              Template
            </span>
          </div>
          <Button
            size='sm'
            color='primary'
            onPress={() => {
              if (selectedTemplate) {
                handleUseTemplate(selectedTemplate);
              }
            }}
          >
            <Trans>Use this template</Trans>
          </Button>
        </div>

        <div className='flex items-center gap-1 mb-4'>
          <button
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
              configTab === 'yaml'
                ? 'bg-default-200 text-foreground'
                : 'text-default-500 hover:bg-default-100'
            }`}
            onClick={() => setConfigTab('yaml')}
           data-testid='agent-factory-section-button-yaml'>
            YAML
          </button>
          <button
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
              configTab === 'json'
                ? 'bg-default-200 text-foreground'
                : 'text-default-500 hover:bg-default-100'
            }`}
            onClick={() => setConfigTab('json')}
           data-testid='agent-factory-section-button-json'>
            JSON
          </button>
          <div className='flex-1' />
          <button
            className='p-1.5 rounded hover:bg-default-100 transition-colors text-default-400 hover:text-default-600'
            onClick={() => handleCopyConfig(configTab === 'yaml' ? templateYaml : templateJson)}
            title='Copy'
           data-testid='agent-factory-section-button-copy'>
            <Copy className='w-4 h-4' />
          </button>
        </div>

        <div className='flex-1 overflow-auto rounded-lg border border-default-200 bg-default-50'>
          <pre className='p-4 text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed'>
            {configTab === 'yaml' ? templateYaml : templateJson}
          </pre>
        </div>
      </div>
    );
  }

  if (pageMode === 'agents-list') {
    return (
      <div className='flex flex-col gap-4 pb-16'>
        <div className='flex items-center gap-3'>
          <h2 className='text-lg font-semibold'>
            <Trans>My agents</Trans>
          </h2>
          <div className='flex-1' />
          <Button
            size='sm'
            color='primary'
            startContent={<Plus className='w-4 h-4' />}
            onPress={() => setPage('create')}
          >
            <Trans>New agent</Trans>
          </Button>
        </div>

        {loading ? (
          <div className='flex justify-center py-8'>
            <Spinner size='lg' />
          </div>
        ) : agents.length === 0 ? (
          <div className='flex flex-col items-center justify-center py-12 text-default-400'>
            <Bot className='w-12 h-12 mb-3 opacity-40' />
            <p className='text-sm'>
              <Trans>No agents yet. Create your first agent to get started.</Trans>
            </p>
          </div>
        ) : (
          <div className='grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3'>
            {agents.map(agent => (
              <div
                key={agent.id}
                className='flex flex-col gap-3 p-4 rounded-lg border border-default-200 hover:border-primary-300 hover:bg-default-50 cursor-pointer transition-colors'
                onClick={() => void handleEditAgent(agent.id)}
              >
                <div className='flex items-start gap-3'>
                  <div className='w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 shrink-0'>
                    {agent.avatar_url ? (
                      <img
                        src={agent.avatar_url}
                        alt={agent.name}
                        className='w-10 h-10 rounded-full object-cover'
                      />
                    ) : (
                      <Bot className='w-5 h-5' />
                    )}
                  </div>
                  <div className='flex-1 min-w-0'>
                    <div className='font-medium text-sm truncate'>
                      {agent.name}
                      <span className='ml-2 text-xs text-default-400'>
                        {agent.agent_type === 'manager' ? 'Manager' : 'General'}
                      </span>
                    </div>
                    <div className='text-xs text-default-400 line-clamp-2'>
                      {agent.description || t`No description`}
                    </div>
                  </div>
                  <span className='text-xs text-default-400 capitalize px-2 py-0.5 rounded bg-default-100 shrink-0'>
                    {agent.status}
                  </span>
                </div>
                <div
                  className='flex items-center gap-1 justify-end'
                  onClick={e => e.stopPropagation()}
                >
                  <Button
                    size='sm'
                    variant='flat'
                    startContent={<MessageSquare className='w-3.5 h-3.5' />}
                    isLoading={startingAgentSessionId === agent.id}
                    onPress={() => void handleStartAgentSession(agent)}
                  >
                    <Trans>Start chat</Trans>
                  </Button>
                  <Button
                    size='sm'
                    color='primary'
                    variant='flat'
                    onPress={() => goPublish(agent.id)}
                  >
                    <Trans>Publish</Trans>
                  </Button>
                  <Button
                    isIconOnly
                    size='sm'
                    variant='light'
                    onPress={() => void handleDelete(agent.id)}
                  >
                    <Trash2 className='w-3.5 h-3.5 text-danger-400' />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const isPublishMode = pageMode === 'publish';
  const isEditMode = pageMode === 'edit-agent';
  const handleHeaderBack = () => {
    if (isEditMode) {
      setPage('agents');
      return;
    }
    setPageMode('quickstart');
  };

  return (
    <div className='flex flex-col gap-6 pb-16'>
      <div className='flex items-center gap-3'>
        {!isPublishMode && (
          <button
            className='p-1 rounded hover:bg-default-100 transition-colors'
            title={isEditMode ? t`Back to my agents` : t`Back`}
            onClick={handleHeaderBack}
           data-testid='agent-factory-section-button-iseditmode-t-back-to-my-agents-t-back'>
            <ArrowLeft className='w-4 h-4 text-default-500' />
          </button>
        )}
        {isEditMode ? (
          <span className='font-semibold text-base'>
            <Trans>My agents</Trans>
          </span>
        ) : isPublishMode ? (
          <span className='font-semibold text-base'>
            <Trans>Publish</Trans>
          </span>
        ) : null}
      </div>

      {isPublishMode && (
        <>
          <section className='flex flex-col gap-2' data-testid='agent-factory-section-section-agent-to-publish-loading'>
            <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
              <Trans>Agent to publish</Trans>
            </h3>
            {loading ? (
              <div className='flex items-center gap-2 text-sm text-default-400'>
                <Spinner size='sm' />
                <Trans>Loading agents…</Trans>
              </div>
            ) : agents.length === 0 ? (
              <div className='flex flex-col gap-2 rounded-lg border border-default-200 p-4'>
                <span className='text-sm text-default-500'>
                  <Trans>You don't have any agents yet. Create one first to publish it.</Trans>
                </span>
                <Button
                  size='sm'
                  color='primary'
                  variant='flat'
                  className='self-start'
                  onPress={() => setPage('create')}
                >
                  <Trans>Create an agent</Trans>
                </Button>
              </div>
            ) : (
              <Select
                label={t`Select an agent`}
                size={32}
                selectedKeys={editingId ? [String(editingId)] : []}
                onSelectionChange={keys => {
                  const value = Array.from(keys)[0] as string | undefined;
                  if (value) {
                    void loadAgentForPublish(Number(value));
                  } else {
                    setEditingId(null);
                  }
                }}
              >
                {agents.map(agent => (
                  <SelectItem key={String(agent.id)}>{agent.name}</SelectItem>
                ))}
              </Select>
            )}
          </section>

          {editingId ? (
            <SlackPublishSection
              agentId={editingId}
              agentName={name}
              agentType={agentType}
              projectId={resolveProjectIdForWorkspace(workspaceId)}
              workspaceId={workspaceId}
              api={api}
              publishChannels={publishChannels}
              onChannelsUpdate={setPublishChannels}
            />
          ) : (
            <p className='text-sm text-default-400'>
              <Trans>Select an agent to configure its publish channels.</Trans>
            </p>
          )}
        </>
      )}

      {isEditMode && (
        <>
          <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-profile-system-prompt-2'>
            <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
              <Trans>Profile</Trans>
            </h3>
            <Input
              label={t`Name`}
              value={name}
              onValueChange={updateName}
              placeholder={t`Agent name`}
            />
            <Input
              label={t`Avatar URL`}
              value={avatarUrl}
              onValueChange={updateAvatarUrl}
              placeholder='https://...'
            />
            <AgentFactoryModelSelect
              value={modelKey}
              options={modelOptions}
              onChange={updateModelKey}
            />
            <Textarea
              label={t`Description`}
              value={description}
              onValueChange={updateDescription}
              placeholder={t`What does this agent do?`}
              minRows={2}
              maxRows={4}
            />
            <div className='flex flex-col gap-2'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span className='text-sm font-medium text-default-700'>
                  <Trans>System prompt</Trans>
                </span>
                <SystemPromptModeToggle
                  value={systemPromptMode}
                  onChange={updateSystemPromptMode}
                />
              </div>
              <Textarea
                aria-label={t`System prompt`}
                value={persona}
                onValueChange={updatePersona}
                placeholder={t`System prompt / persona instructions`}
                minRows={3}
                maxRows={8}
              />
            </div>
          </section>

          <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-workspace-binding-the-previous-2'>
            <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
              <Trans>Workspace binding</Trans>
            </h3>
            <WorkspaceBindingPicker
              projects={projects}
              workspaceId={workspaceId}
              boundWorkspaceId={boundWorkspaceId}
              boundWorkspaceMissing={boundWorkspaceMissing}
              onWorkspaceChange={updateWorkspaceId}
              idPrefix='workspace-binding-prev-'
            />
            {boundWorkspaceMissing ? (
              <p className='text-xs text-warning-500'>
                <Trans>
                  The previously bound workspace no longer exists. Please pick a different one.
                </Trans>
              </p>
            ) : null}
          </section>

          {renderKnowledgeBaseSection()}

          <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-skills-no-skills-available-2'>
            <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
              <Trans>Skills</Trans>
            </h3>
            {availableSkills.length > 0 ? (
              <div className='flex flex-col gap-2 max-h-48 overflow-y-auto p-2 rounded-lg border border-default-200'>
                {availableSkills.map(skill => (
                  <label
                    key={skill.name}
                    className='flex items-start gap-2 cursor-pointer hover:bg-default-50 rounded p-1.5 transition-colors'
                   data-testid={`agent-factory-section-label-2-skill-${skill.name}`}>
                    <Checkbox
                      size='sm'
                      isSelected={selectedSkills.includes(skill.name)}
                      onValueChange={() => toggleSkill(skill.name)}
                    />
                    <div className='flex flex-col'>
                      <span className='text-sm font-medium'>{skill.name}</span>
                      {skill.description && (
                        <span className='text-xs text-default-400'>{skill.description}</span>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <p className='text-xs text-default-400'>
                <Trans>No skills available.</Trans>
              </p>
            )}
            {selectedAvailableSkills.length > 0 && (
              <div className='flex flex-wrap gap-1.5'>
                {selectedAvailableSkills.map(skill => (
                  <span
                    key={skill}
                    className='text-xs px-2 py-0.5 rounded-full bg-primary-100 text-primary-700'
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </section>

          <div className='flex gap-2'>
            <Button
              color='primary'
              size='sm'
              isLoading={savingAction === 'save'}
              isDisabled={savingAction !== null}
              onPress={() => void handleSave()}
            >
              {editingId ? t`Save changes` : t`Create agent`}
            </Button>
            {editingId && (
              <Button
                size='sm'
                variant='flat'
                startContent={<MessageSquare className='w-3.5 h-3.5' />}
                isLoading={startingAgentSessionId === editingId}
                isDisabled={savingAction !== null}
                onPress={handleStartCurrentAgentSession}
              >
                <Trans>Start chat</Trans>
              </Button>
            )}
            {editingId && (
              <Button
                size='sm'
                color='danger'
                variant='flat'
                onPress={() => void handleDelete(editingId)}
              >
                <Trans>Delete agent</Trans>
              </Button>
            )}
          </div>

          {isEditMode && editingId && (
            <section className='flex flex-col gap-3' data-testid='agent-factory-section-section-published-channels-manage-publ'>
              <div className='flex items-center justify-between'>
                <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
                  <Trans>Published channels</Trans>
                </h3>
                <Button
                  size='sm'
                  variant='flat'
                  color='primary'
                  onPress={() => goPublish(editingId)}
                >
                  <Trans>Manage publishing</Trans>
                </Button>
              </div>
              {publishChannels.length === 0 ? (
                <p className='text-sm text-default-400'>
                  <Trans>This agent has not been published to any channel yet.</Trans>
                </p>
              ) : (
                <div className='flex flex-col gap-2'>
                  {publishChannels.map(channel => (
                    <div
                      key={channel.id}
                      className='flex items-center justify-between p-3 rounded-lg border border-default-200'
                    >
                      <div className='flex flex-col'>
                        <span className='text-sm font-medium capitalize inline-flex items-center gap-1.5'>
                          {channel.platform === 'slack' && <SlackColorIcon className='w-3.5 h-3.5' />}
                          {isLarkPlatform(channel.platform) && <FeishuColorIcon className='w-3.5 h-3.5' />}
                          {channel.platform === 'telegram' && <TelegramColorIcon className='w-3.5 h-3.5' />}
                          {isDingTalkPlatform(channel.platform) && <DingTalkColorIcon className='w-3.5 h-3.5' />}
                          {isWhatsAppPlatform(channel.platform) && <WhatsappColorIcon className='w-3.5 h-3.5' />}
                          {isHttpApiPlatform(channel.platform) && <Globe className='w-3 h-3' />}
                          {channel.platform === 'slack'
                            ? 'Slack'
                            : isLarkPlatform(channel.platform)
                              ? 'Lark'
                              : channel.platform === 'telegram'
                                ? 'Telegram'
                                : isDingTalkPlatform(channel.platform)
                                  ? 'DingTalk'
                                  : isWhatsAppPlatform(channel.platform)
                                    ? 'WhatsApp'
                                    : isHttpApiPlatform(channel.platform)
                                      ? 'HTTP API'
                                      : channel.platform}
                          {channel.is_default && (
                            <span className='text-[10px] px-1.5 py-0.5 rounded bg-success-100 text-success-700'>
                              <Trans>Default</Trans>
                            </span>
                          )}
                        </span>
                        <span className='text-xs text-default-400'>
                          {channel.external_name || channel.external_ref_id}
                        </span>
                      </div>
                      <div className='flex items-center gap-2'>
                        {!channel.is_default && (
                          <Button
                            size='sm'
                            variant='light'
                            isLoading={settingDefaultChannelId === channel.id}
                            onPress={() => void handleSetDefaultPublishChannel(channel)}
                          >
                            <Trans>Set default</Trans>
                          </Button>
                        )}
                        <span className='text-xs text-default-400 capitalize px-2 py-0.5 rounded bg-default-100'>
                          {channel.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {isEditMode && editingId && <AgentScheduleSection agentId={editingId} api={api} />}
        </>
      )}
    </div>
  );
},
);
