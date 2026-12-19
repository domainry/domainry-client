import type { MCPOAuthConfig } from './plugin.js';

export type MCPTransportType = 'stdio' | 'http' | 'sse';

export type MCPAuthKind = 'none' | 'httpOAuth' | 'httpStaticToken' | 'custom';

export type MCPAuthStatus =
  | 'unsupported'
  | 'available'
  | 'awaiting_callback'
  | 'pending'
  | 'authenticated'
  | 'failed'
  | 'timed_out';

export interface MCPServerRuntimeProfile {
  serverName: string;
  configSignature: string;
  transport: MCPTransportType;
  authKind: MCPAuthKind;
  supportsAuth: boolean;
}

export interface MCPAuthState {
  serverName: string;
  configSignature: string;
  authKind: MCPAuthKind;
  supportsAuth: boolean;
  status: MCPAuthStatus;
  message?: string;
  updatedAt: number;
}

export interface MCPAuthStartResult {
  started: boolean;
  state: MCPAuthState;
  authUrl?: string;
}

export interface OAuthTokenData {
  accessToken: string;
  refreshToken?: string;
  issuedAt: number;
  expiresAt: number;
  tokenEndpoint: string;
  clientId: string;
  clientSecret?: string;
}

export interface OAuthClientData {
  clientId: string;
  clientSecret?: string;
  clientIdIssuedAt?: number;
  clientSecretExpiresAt?: number;
  registrationEndpoint: string;
  redirectUri?: string;
}

export type { MCPOAuthConfig };
