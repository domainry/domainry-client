import type { ConsoleSession } from '@domainry/client-core';

export type IdentitySession = ConsoleSession & {
  user: { user_id: string; name?: string; email?: string };
  defaultRole: string;
  permissions: readonly string[];
};

type IdentitySessionResponse = {
  access_token: string;
  tenant_id: string;
  default_role: string;
  permissions?: string[];
  user: { user_id: string; name?: string; email?: string };
};

export type IdentityProviderChallenge = {
  provider: string;
  state: string;
  type?: string;
  masked_destination?: string;
  expires_at?: string;
};

type AuthenticationChallenge = {
  status: 'challenge_required';
  challenge?: IdentityProviderChallenge;
};

export class IdentityChallengeRequired extends Error {
  readonly challenge: IdentityProviderChallenge;

  constructor(challenge: IdentityProviderChallenge) {
    super('当前登录需要完成额外身份验证');
    this.name = 'IdentityChallengeRequired';
    this.challenge = challenge;
  }
}

export async function login(consoleUrl: string, login: string, password: string): Promise<IdentitySession> {
  if (isDesktopShell()) {
    return parseIdentityResponse(await desktopInvoke('desktop_identity_login', {
      consoleUrl,
      login,
      password,
    }));
  }
  return identityRequest(consoleUrl, 'login', { login, password });
}

export async function refresh(consoleUrl: string): Promise<IdentitySession> {
  if (isDesktopShell()) {
    return parseIdentityResponse(await desktopInvoke('desktop_identity_refresh', { consoleUrl }));
  }
  return identityRequest(consoleUrl, 'refresh', {});
}

export async function verifyProvider(
  consoleUrl: string,
  provider: string,
  state: string,
  code: string,
): Promise<IdentitySession> {
  if (isDesktopShell()) {
    return parseIdentityResponse(await desktopInvoke('desktop_identity_verify', {
      consoleUrl,
      provider,
      challengeState: state,
      code,
    }));
  }
  return identityRequest(consoleUrl, `providers/${encodeURIComponent(provider)}/verify`, { state, code });
}

export async function logout(consoleUrl: string, session: IdentitySession): Promise<void> {
  if (isDesktopShell()) {
    await desktopInvoke('desktop_identity_logout', {
      consoleUrl,
      accessToken: session.accessToken,
      tenantId: session.tenantId,
    });
    return;
  }
  const response = await fetch(joinUrl(consoleUrl, '/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${session.accessToken}`,
      'x-tenant-id': session.tenantId,
      'x-domainry-product-surface': 'engineer_workspace',
    },
    body: '{}',
  });
  if (!response.ok) throw new Error(`退出登录失败（${response.status}）`);
}

async function identityRequest(
  consoleUrl: string,
  action: string,
  input: Record<string, string>,
): Promise<IdentitySession> {
  const response = await fetch(joinUrl(consoleUrl, `/api/auth/${action}`), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'x-domainry-product-surface': 'engineer_workspace',
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`身份认证失败（${response.status}）：${await response.text()}`);
  return parseIdentityResponse(await response.json());
}

function parseIdentityResponse(payload: unknown): IdentitySession {
  const challenge = payload && typeof payload === 'object' && 'status' in payload
    ? payload as AuthenticationChallenge
    : null;
  if (challenge?.status === 'challenge_required') {
    if (!challenge.challenge?.provider || !challenge.challenge.state) {
      throw new Error('Console 返回了无效身份验证挑战');
    }
    throw new IdentityChallengeRequired(challenge.challenge);
  }
  const value = payload as IdentitySessionResponse;
  if (!value?.access_token || !value.tenant_id || !value.user?.user_id) {
    throw new Error('Console 返回了无效身份会话');
  }
  return {
    accessToken: value.access_token,
    tenantId: value.tenant_id,
    defaultRole: value.default_role,
    permissions: value.permissions ?? [],
    user: value.user,
  };
}

function isDesktopShell(): boolean {
  return '__TAURI_INTERNALS__' in window;
}

async function desktopInvoke(command: string, args: Record<string, string>): Promise<unknown> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(command, args);
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}
