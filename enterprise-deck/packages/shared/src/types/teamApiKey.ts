/**
 * Team API Key (Team-level BYOK) shared types.
 *
 * NOTE: These types describe a mocked contract used by the Deck client.
 * Once the Dashboard backend exposes the real endpoints, this file should
 * remain unchanged and only the backing service implementation needs to
 * be swapped over.
 */

export type TeamApiKeyStatus = 'ok' | 'invalid_key' | 'invalid_base_url' | 'unauthorized';

export type TeamApiKeyRole = 'owner' | 'member';

export interface TeamApiKeyModel {
  modelId: string;
  displayName: string;
  /** Icon hint passed through to `getModelIconByModelId`. */
  icon?: string;
  enabled: boolean;
  contextWindow?: string;
  contextWindows?: Array<{ display: string; tokens: number }>;
  rawContextWindow?: number;
  maxInputTokens?: number;
  defaultMaxOutputTokens?: number;
  allowThinking?: boolean;
  reasoningLevels?: Array<{ level: number; label: string }>;
  defaultReasoningLevel?: number;
  effortLevels?: Array<{ level: number; label: string }>;
  defaultEffortLevel?: number;
  supportsAdaptiveThinking?: boolean;
  defaultThinkingEnabled?: boolean;
}

export interface TeamApiKeyProvider {
  /** Stable team id, mirrors `TeamInfo.id`. */
  teamId: string;
  teamName: string;
  /** Stable model config id returned by Dashboard. */
  configId?: string;
  /** Human-readable model config name returned by Dashboard. */
  configName?: string;
  /** Logical BYOK provider id (e.g. `openai`, `anthropic`). */
  providerId: string;
  /**
   * BYOK API protocol format from the dashboard team model configuration.
   * This describes the request format rather than a provider and is forwarded
   * to the proxy as `byok.protocol`.
   */
  protocol?: string;
  providerLabel: string;
  /** Editable by all members; persisted via the team save API. */
  apiKey: string;
  /** Returned by the backend; read-only on Deck. */
  baseUrl: string;
  /** Master switch for the entire provider row. */
  enabled: boolean;
  /**
   * Authoritative availability from the team dashboard. When false, local
   * visibility preferences remain persisted but cannot be changed or used.
   */
  teamEnabled?: boolean;
  models: TeamApiKeyModel[];
  status: TeamApiKeyStatus;
  /** Optional human-readable error explanation, surfaced inline. */
  errorMessage?: string;
  /** Current viewer's role relative to this team. */
  role: TeamApiKeyRole;
}

export interface TeamApiKeySaveInput {
  teamId: string;
  configId?: string;
  apiKey: string;
  /** Subset of `models[].modelId` to enable; everything else becomes disabled. */
  enabledModelIds: string[];
}

export interface TeamApiKeyToggleProviderInput {
  teamId: string;
  configId?: string;
  enabled: boolean;
}

export interface TeamApiKeyToggleModelInput {
  teamId: string;
  configId?: string;
  modelId: string;
  enabled: boolean;
}
