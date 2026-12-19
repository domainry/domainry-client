export interface ComposioToolInputSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
}

export type ComposioIntegrationAuthStatus =
  | 'not_required'
  | 'not_connected'
  | 'connected'
  | 'expired'
  | 'disabled'
  | 'unknown';

export interface ComposioConnectedAccount {
  id: string;
  toolkitSlug: string;
  status: string;
  alias?: string;
  updatedAt?: string;
}

export interface ComposioIntegrationCategory {
  id: string;
  name: string;
}

export interface ComposioIntegrationItem {
  id: string;
  provider: 'composio';
  toolkitSlug: string;
  displayName: string;
  description: string;
  logo?: string;
  category?: ComposioIntegrationCategory;
  defaultPrompt: string;
  authRequired: boolean;
  authStatus: ComposioIntegrationAuthStatus;
  connectedAccountId?: string;
  enabled: boolean;
  available: boolean;
  toolCount: number;
}

export interface ComposioIntegrationListRequest {
  cursor?: string;
  limit?: number;
  search?: string;
  category?: string;
}

export interface ComposioIntegrationListPage {
  items: ComposioIntegrationItem[];
  nextCursor?: string;
  totalItems?: number;
}

export interface ComposioToolDescriptor {
  name: string;
  slug: string;
  toolkitSlug: string;
  toolkitName: string;
  description: string;
  inputSchema: ComposioToolInputSchema;
  isReadOnly?: boolean;
}

export type ComposioActivationScope =
  | { type: 'global' }
  | { type: 'project'; projectId: number };

export interface ComposioAuthorizeRequest {
  toolkitSlug: string;
  callbackUrl?: string;
  returnUrl?: string;
  /** Cloud callers use this to distinguish global installation from project-local activation. */
  activationScope?: ComposioActivationScope;
}

export interface ComposioAuthorizationRequiredResult {
  requiresAuthorization: true;
  attemptId: string;
  redirectUrl: string;
  expiresAt: string;
  linkToken?: string;
  connectedAccountId?: string;
}

export interface ComposioAuthorizationNotRequiredResult {
  requiresAuthorization: false;
  connectedAccountId?: string;
}

export type ComposioAuthorizeResult =
  | ComposioAuthorizationRequiredResult
  | ComposioAuthorizationNotRequiredResult;

export interface ComposioAuthorizationCallbackAck {
  attemptId: string;
  toolkitSlug: string;
  status: 'acknowledged';
  acknowledgedAt: string;
  returnUrl?: string;
}

export interface ComposioAuthorizationActiveResult {
  attemptId: string;
  toolkitSlug: string;
  authStatus: 'connected';
  connectedAccountId: string;
  activationScope?: ComposioActivationScope;
}

export interface ComposioActivationResult {
  toolkitSlug: string;
  enabled: true;
  available: boolean;
  tools: ComposioToolDescriptor[];
}

export interface ComposioDisconnectRequest {
  toolkitSlug: string;
  connectedAccountId: string;
}

export interface ComposioDisconnectResult {
  toolkitSlug: string;
  connectedAccountId: string;
  disconnected: true;
}

export interface ComposioExecuteToolRequest {
  name: string;
  arguments: Record<string, unknown>;
}

export interface ComposioExecuteToolResult {
  data?: unknown;
  error?: unknown;
  logId?: string;
}
