import type { ConsoleSession } from '@domainry/client-core';

export type IdentitySession = ConsoleSession & {
  user: { user_id: string; name?: string; email?: string };
  defaultRole: string;
  permissions: readonly string[];
};

type IdentitySessionResponse = {
  access_token: string;
  expires_at: string;
  tenant_id: string;
  default_role: string;
  permissions?: string[];
  must_change_password?: boolean;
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

export async function retryLocalLogin<T>(
  submit: () => Promise<T>,
  onRetry: () => void,
  wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms)),
): Promise<T> {
  const delays = [400, 800, 1600, 2400, 3200, 4000];
  for (let attempt = 0; ; attempt++) {
    try {
      return await submit();
    } catch (error) {
      if (error !== 'local_login_connection_refused') throw error;
      if (attempt >= delays.length) throw new Error('本机企业控制台仍无法连接，请检查服务是否已启动。');
      onRetry();
      await wait(delays[attempt]!);
    }
  }
}

export async function login(consoleUrl: string, login: string, password: string, onRetry = () => {}): Promise<IdentitySession> {
  if (isDesktopShell()) {
    return parseIdentityResponse(consoleUrl, await retryLocalLogin(() => desktopInvoke('desktop_identity_login', {
      consoleUrl,
      login,
      password,
    }), onRetry));
  }
  return identityRequest(consoleUrl, 'login', { login, password });
}

export async function refresh(consoleUrl: string): Promise<IdentitySession> {
  if (isDesktopShell()) {
    return parseIdentityResponse(consoleUrl, await desktopInvoke('desktop_identity_refresh', { consoleUrl }));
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
    return parseIdentityResponse(consoleUrl, await desktopInvoke('desktop_identity_verify', {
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
  const response = await fetch(joinUrl(apiOrigin(consoleUrl), '/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${session.accessToken}`,
      'x-tenant-id': session.tenantId,
      'x-domainry-product-surface': 'engineer_workspace',
      ...csrfHeaders(),
    },
    body: '{}',
  });
  if (!response.ok) throw new Error(`退出登录失败（${response.status}）`);
}

async function identityRequest(
  consoleUrl: string,
  action: string,
  input: Record<string, string>,
  canRetry = true,
): Promise<IdentitySession> {
  const csrf = csrfHeaders();
  const response = await fetch(joinUrl(apiOrigin(consoleUrl), `/api/auth/${action}`), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'x-domainry-product-surface': 'engineer_workspace',
      ...csrf,
    },
    body: JSON.stringify(input),
  });
  if (canRetry && action === 'refresh' && response.status === 403 && csrf['x-csrf-token']) {
    const rotated = csrfHeaders()['x-csrf-token'];
    if (rotated && rotated !== csrf['x-csrf-token']) {
      return identityRequest(consoleUrl, action, input, false);
    }
  }
  if (!response.ok) throw new Error(`身份认证失败（${response.status}）：${await response.text()}`);
  return parseIdentityResponse(consoleUrl, await response.json());
}

function parseIdentityResponse(consoleUrl: string, payload: unknown): IdentitySession {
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
  if (value.must_change_password) throw new Error('请先更新初始密码');
  return {
    accessToken: value.access_token,
    ...controlTokenProvider(consoleUrl, value),
    tenantId: value.tenant_id,
    defaultRole: value.default_role,
    permissions: value.permissions ?? [],
    user: value.user,
  };
}

export function isDesktopShell(): boolean {
  return '__TAURI_INTERNALS__' in window;
}

export function defaultConsoleUrl(): string {
  if (!isDesktopShell() && typeof window !== 'undefined' && /^https?:\/\//.test(window.location.origin)) {
    if (window.location.port !== '4173') {
      return window.location.origin;
    }
  }
  return localConsole;
}

export function isSameOriginWebMode(consoleUrl: string): boolean {
  if (isDesktopShell() || typeof window === 'undefined') return false;
  return consoleUrl.replace(/\/$/, '') === window.location.origin.replace(/\/$/, '');
}

async function desktopInvoke(command: string, args: Record<string, string>): Promise<unknown> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(command, args);
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}

const localConsole = 'http://127.0.0.1:31800';

export function apiOrigin(consoleUrl: string): string {
  if (consoleUrl !== localConsole || typeof window === 'undefined' || isDesktopShell()) return consoleUrl;
  const origin = window.location?.origin;
  if (origin === 'http://127.0.0.1:4173' || origin === 'http://localhost:4173') return origin;
  return consoleUrl;
}

function csrfHeaders(): Record<string, string> {
  const token = document.cookie.split('; ').find(pair => pair.startsWith('praxis_console_csrf='));
  return token ? { 'x-csrf-token': token.slice(token.indexOf('=') + 1) } : {};
}

function base64URL(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

type PluginOperation = { operation: 'install' | 'invoke'; pluginKey: string; body: string };

export function pluginCatalog(consoleUrl: string, session: IdentitySession, signal: AbortSignal) {
  return pluginRequest(consoleUrl, session, signal);
}

export async function pluginRequest(consoleUrl: string, session: IdentitySession, signal: AbortSignal, action?: PluginOperation): Promise<unknown> {
  if (action && (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(action.pluginKey) ||
    !['install', 'invoke'].includes(action.operation))) throw new Error('无效的插件请求');
  signal.throwIfAborted();
  if (isDesktopShell()) {
    return desktopInvoke('desktop_plugin_catalog', { ...action, consoleUrl, tenantId: session.tenantId, userId: session.user.user_id });
  }
  const target = await browserSession(consoleUrl, session.tenantId, 'plugins') as IdentitySessionResponse;
  if (target?.tenant_id !== session.tenantId || target?.user?.user_id !== session.user.user_id ||
      !target.access_token || !(Date.parse(target.expires_at) > Date.now())) throw new Error('插件身份与当前账号不匹配');
  const path = action ? '/packages/' + encodeURIComponent(action.pluginKey) + '/' + action.operation : '/catalog?approved_only=true';
  const response = await fetch(apiOrigin(consoleUrl) + '/api/plugins-management/v1' + path, {
    method: action ? 'POST' : 'GET', body: action?.body,
    headers: { authorization: 'Bearer ' + target.access_token, ...(action && { 'content-type': 'application/json' }) }, signal,
    credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('插件请求失败（' + response.status + '）');
  return response.json();
}

async function controlSession(consoleUrl: string, tenantId: string): Promise<unknown> {
  if (isDesktopShell()) {
    return desktopInvoke('desktop_control_session', { consoleUrl, tenantId });
  }
  return browserSession(consoleUrl, tenantId, 'code');
}

async function browserSession(consoleUrl: string, tenantId: string, service: 'code' | 'plugins'): Promise<unknown> {
  const origin = apiOrigin(consoleUrl);
  const verifier = base64URL(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64URL(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const callback = '/api/' + service + '/v1/auth/callback';
  const params = new URLSearchParams({
    client_id: service === 'code' ? 'praxis-control' : 'praxis-plugins',
    redirect_uri: consoleUrl + callback,
    state,
    code_challenge: base64URL(new Uint8Array(digest)),
    code_challenge_method: 'S256',
  });
  const auth = await fetch(origin + '/api/auth/authorize?' + params, {
    credentials: 'include', cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  if (!auth.ok) throw new Error(`工作区授权失败（${auth.status}）：${await auth.text()}`);
  const returned = new URL(auth.url);
  const code = returned.searchParams.get('code');
  if (auth.status !== 204 || returned.origin !== origin || returned.pathname !== callback ||
      returned.hash || !code || returned.searchParams.size !== 2 || returned.searchParams.get('state') !== state) {
    throw new Error('工作区授权回调校验失败');
  }
  const exchange = await fetch(origin + '/api/' + service + '/v1/auth/code/exchange', {
    method: 'POST', credentials: 'include', cache: 'no-store', redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, return_url: consoleUrl + callback, tenant_id: tenantId }),
  });
  if (!exchange.ok) throw new Error(`工作区授权失败（${exchange.status}）`);
  return exchange.json();
}

function controlTokenProvider(consoleUrl: string, identity: IdentitySessionResponse) {
  let token = '';
  let expires = 0;
  let pending: Promise<string> | undefined;
  const controlToken = async () => {
    if (token && Date.now() + 30_000 < expires) return token;
    pending ??= controlSession(consoleUrl, identity.tenant_id).then(raw => {
      const target = raw as IdentitySessionResponse;
      const expiry = Date.parse(target?.expires_at);
      if (target?.tenant_id !== identity.tenant_id || target.user?.user_id !== identity.user.user_id ||
          !target.access_token || !Number.isFinite(expiry) || expiry <= Date.now()) {
        throw new Error('工作区授权与当前登录身份不一致或已失效，请重新登录');
      }
      expires = expiry;
      token = target.access_token;
      return token;
    }).catch(error => {
      if (/^(工作区授权失败|身份认证失败|工作区授权交换失败)（401）/.test(error instanceof Error ? error.message : String(error))) {
        throw Object.assign(new Error('企业登录已过期，请退出账号后重新登录。'), { status: 401 });
      }
      throw error;
    }).finally(() => { pending = undefined; });
    return pending;
  };
  return {
    controlToken,
    invalidateControlToken(rejected: string) {
      // A delayed 401 for the old token must not evict its replacement.
      if (token === rejected) token = '';
    },
  };
}

export const controlFetch: typeof fetch = async (input, init) => {
  if (!isDesktopShell()) return fetch(input, init);
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  const { invoke } = await import('@tauri-apps/api/core');
  const result = await invoke<{ status: number; body: string }>('desktop_control_request', {
    consoleUrl: url.origin,
    path: url.pathname,
    accessToken: headers.get('authorization')?.replace(/^Bearer /, ''),
    body: init?.body ?? null,
    idempotencyKey: headers.get('idempotency-key'),
  });
  return new Response(result.body || null, { status: result.status });
};
