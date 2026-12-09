import { PROTOCOL_VERSION as PRAXIS_PROTOCOL_VERSION } from '@praxis/protocol';
import { spawn } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { createServer } from 'node:http';

const consoleUrl = (process.env.DOMAINRY_CONSOLE_URL ?? 'http://127.0.0.1:31800').replace(/\/$/, '');
const consoleLogin = process.env.DOMAINRY_CONSOLE_LOGIN?.trim() || 'admin@example.com';
const consolePassword = process.env.DOMAINRY_CONSOLE_PASSWORD || 'Domainry!123';
const timeoutMs = positiveInteger(process.env.DOMAINRY_E2E_TIMEOUT_MS ?? '600000');
const startedAt = Date.now();
const suffix = `${startedAt}_${Math.random().toString(16).slice(2)}`;
const repositoryCloneUrl = requiredEnvironment('DOMAINRY_E2E_REPOSITORY_CLONE_URL');
const repositoryBranch = process.env.DOMAINRY_E2E_REPOSITORY_BRANCH?.trim() || 'main';
const provider = process.env.DOMAINRY_E2E_PROVIDER?.trim() || 'openai';
const providerProtocol = process.env.DOMAINRY_E2E_PROVIDER_PROTOCOL?.trim() || 'openai';
const codingAgentProvider = process.env.DOMAINRY_E2E_CODING_AGENT_PROVIDER?.trim() || 'codex-acp';
const providerModel = process.env.DOMAINRY_E2E_PROVIDER_MODEL?.trim()
  || (codingAgentProvider === 'codex-acp'
    ? 'current'
    : requiredEnvironment('DOMAINRY_E2E_PROVIDER_MODEL'));
const providerSecrets = codingAgentProvider === 'codex-acp'
  ? null
  : parseProviderSecrets(requiredEnvironment('DOMAINRY_E2E_PROVIDER_SECRETS_JSON'));
const repositoryUrl = publicRepositoryUrl(repositoryCloneUrl);
const gitProviderEndpoint = process.env.DOMAINRY_E2E_GIT_PROVIDER_ENDPOINT?.trim() || repositoryUrl.origin;
const engineerLogin = `engineer.e2e.${suffix.replaceAll('_', '.')}@example.com`;
const engineerPassword = `Domainry!123-${suffix}`;
const installationId = `installation_e2e_mobile_${suffix}`;
const encoder = new TextEncoder();
let administratorSession;
let consoleSession;
let workspaceId = '';
let deviceId = '';

function requiredEnvironment(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the real Console acceptance flow`);
  return value;
}

function publicRepositoryUrl(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('DOMAINRY_E2E_REPOSITORY_CLONE_URL must be a credential-free public HTTPS URL');
  }
  return parsed;
}

function parseProviderSecrets(value) {
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    throw new Error(`DOMAINRY_E2E_PROVIDER_SECRETS_JSON must be a JSON object: ${error.message}`);
  }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
    throw new Error('DOMAINRY_E2E_PROVIDER_SECRETS_JSON must be a JSON object');
  }
  for (const [key, secret] of Object.entries(parsed)) {
    if (!key.trim() || typeof secret !== 'string' || !secret) {
      throw new Error('DOMAINRY_E2E_PROVIDER_SECRETS_JSON values must be non-empty strings');
    }
  }
  return parsed;
}

function positiveInteger(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error('timeout must be a positive integer');
  return parsed;
}

function deadline() {
  return startedAt + timeoutMs;
}

function ensureWithinDeadline(label) {
  if (Date.now() >= deadline()) throw new Error(`${label} timed out after ${timeoutMs}ms`);
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function requestResponse(url, init = {}) {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const body = await response.text();
  if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${url} failed (${response.status}): ${body}`);
  return { data: body ? JSON.parse(body) : null, headers: response.headers };
}

async function requestJson(url, init = {}) {
  return (await requestResponse(url, init)).data;
}

async function control(path, init = {}) {
  if (!consoleSession || !deviceId) throw new Error('Console session and DeviceRegistration are required');
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${consoleSession.access_token}`);
  headers.set('x-tenant-id', consoleSession.tenant_id);
  headers.set('x-domainry-device-id', deviceId);
  if (init.method && init.method !== 'GET' && !headers.has('idempotency-key')) {
    headers.set('idempotency-key', `code-${suffix}-${Math.random().toString(16).slice(2)}`);
  }
  return requestJson(`${consoleUrl}/api/code${path}`, { ...init, headers });
}

async function consoleResponse(path, init = {}, session = consoleSession) {
  if (!session) throw new Error('Console session is required');
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${session.access_token}`);
  headers.set('x-tenant-id', session.tenant_id);
  return requestResponse(`${consoleUrl}${path}`, { ...init, headers });
}

async function console(path, init = {}, session = consoleSession) {
  return (await consoleResponse(path, init, session)).data;
}

async function login(loginName, password) {
  const session = await requestJson(`${consoleUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-domainry-product-surface': 'engineer_workspace',
    },
    body: JSON.stringify({ login: loginName, password }),
  });
  if (!session.access_token || !session.tenant_id || !session.user?.user_id) {
    throw new Error(`Console returned an invalid Identity session: ${JSON.stringify(session)}`);
  }
  return session;
}

function mutationHeaders(prefix) {
  return {
    'content-type': 'application/json',
    'idempotency-key': `${prefix}-${suffix}-${Math.random().toString(16).slice(2)}`,
  };
}

async function source(path, input) {
  return console(`/api/sources/${path}`, {
    method: 'POST',
    headers: mutationHeaders(`source-${path.replaceAll('/', '-')}`),
    body: JSON.stringify(input),
  }, administratorSession);
}

async function workspaceCommand(command) {
  return control('/v1/workspaces/command', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(command),
  });
}

async function getWorkspace() {
  const result = await workspaceCommand({ command: 'get', params: { workspaceId } });
  if (result.result !== 'workspace') throw new Error(`unexpected Workspace result: ${JSON.stringify(result)}`);
  return result.data;
}

async function waitForWorkspaceStatus(expected) {
  for (;;) {
    ensureWithinDeadline(`Workspace ${expected}`);
    const workspace = await getWorkspace();
    if (workspace.status === expected) return workspace;
    if (workspace.status === 'failed') throw new Error(`Workspace failed: ${JSON.stringify(workspace)}`);
    await delay(500);
  }
}

async function connection() {
  return control(`/v1/workspaces/${encodeURIComponent(workspaceId)}/connection`);
}

async function runtime(path, init = {}) {
  const route = await connection();
  const headers = new Headers(init.headers);
  headers.set('x-secret-key', route.access.token);
  return requestJson(`${route.endpoint.replace(/\/$/, '')}${path}`, { ...init, headers });
}

async function runtimeResponse(path, init = {}) {
  const route = await connection();
  const headers = new Headers(init.headers);
  headers.set('x-secret-key', route.access.token);
  return fetch(`${route.endpoint.replace(/\/$/, '')}${path}`, {
    cache: 'no-store',
    ...init,
    headers,
  });
}

async function completeCodexBrowserOAuth(challenge) {
  const authorizationUrl = new URL(challenge.url);
  if (
    authorizationUrl.protocol !== 'https:'
    || authorizationUrl.hostname !== 'auth.openai.com'
    || authorizationUrl.searchParams.get('redirect_uri') !== 'http://127.0.0.1:1455/auth/callback'
  ) {
    throw new Error('Codex returned an invalid browser OAuth authorization URL');
  }

  let complete;
  const completed = new Promise((resolve, reject) => {
    complete = { resolve, reject };
  });
  const server = createServer(async (request, response) => {
    try {
      const callback = new URL(request.url ?? '/', 'http://127.0.0.1:1455');
      if (request.method !== 'GET' || callback.pathname !== '/auth/callback' || !callback.search) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }
      const upstream = await runtimeResponse(
        `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication/callback`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ rawQuery: callback.search.slice(1) }),
        },
      );
      const body = await upstream.text();
      response.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') ?? 'text/html; charset=utf-8',
        'content-length': Buffer.byteLength(body),
        'cache-control': 'no-store',
      });
      response.end(body);
      if (!upstream.ok) throw new Error(`Codex OAuth callback failed (${upstream.status}): ${body}`);
      complete.resolve();
    } catch (error) {
      complete.reject(error);
    } finally {
      server.close();
    }
  });
  server.on('error', error => complete.reject(error));
  await new Promise((resolve, reject) => {
    server.listen(1455, '127.0.0.1', resolve);
    server.once('error', reject);
  });

  process.stdout.write(`\nCodex 浏览器 OAuth：${challenge.message}\n${challenge.url}\n\n`);
  openDefaultBrowser(challenge.url);
  const timer = setTimeout(
    () => complete.reject(new Error('Codex browser OAuth callback timed out')),
    Math.max(1, deadline() - Date.now()),
  );
  try {
    await completed;
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

function openDefaultBrowser(url) {
  let command;
  let args;
  if (process.platform === 'darwin') {
    command = '/usr/bin/open';
    args = [url];
  } else if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/C', 'start', '', url];
  } else {
    command = 'xdg-open';
    args = [url];
  }
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.unref();
}

async function completeCodingAgentAuthentication(operation) {
  if (codingAgentProvider !== 'codex-acp') return operation;
  let complete = false;
  operation.then(
    () => { complete = true; },
    () => { complete = true; },
  );
  let acceptedChallenge = '';
  while (!complete) {
    ensureWithinDeadline('Codex login');
    const authentication = await runtime(
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`,
    );
    const challenge = authentication.challenge;
    if (authentication.state === 'awaiting_user' && challenge?.challengeId !== acceptedChallenge) {
      acceptedChallenge = challenge.challengeId;
      if (authentication.method === 'chat-gpt') {
        await completeCodexBrowserOAuth(challenge);
      } else {
        process.stdout.write(`\nCodex 登录：${challenge.message}\n${challenge.url}\n\n`);
        await runtime(
          `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/coding-agent/authentication`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ challengeId: challenge.challengeId, decision: 'accept' }),
          },
        );
      }
    }
    await delay(500);
  }
  return operation;
}

async function sign(privateKey, value, context, issuedAt) {
  const payload = encoder.encode(`${JSON.stringify(value)}\n${context}\n${issuedAt}`);
  const signature = await webcrypto.subtle.sign('Ed25519', privateKey, payload);
  return Buffer.from(signature).toString('base64url');
}

async function registerMobileDevice() {
  const keys = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  const digest = Buffer.from(await webcrypto.subtle.digest('SHA-256', Buffer.from(publicKey, 'base64url'))).toString('hex');
  const unsigned = {
    displayName: 'Domainry E2E Mobile',
    platform: 'mobile',
    installationId,
    keyFingerprint: `sha256:${digest}`,
    publicKey,
  };
  const issuedAt = Date.now();
  const registration = await console('/api/console/devices', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': `device-register-${suffix}`,
    },
    body: JSON.stringify({
      display_name: unsigned.displayName,
      platform: unsigned.platform,
      installation_id: unsigned.installationId,
      key_fingerprint: unsigned.keyFingerprint,
      public_key: unsigned.publicKey,
      proof: {
        issued_at: issuedAt,
        signature: await sign(keys.privateKey, unsigned, 'domainry-console-device-registration-v1', issuedAt),
      },
    }),
  }, consoleSession);
  const trusted = await console(`/api/console/devices/${encodeURIComponent(registration.id)}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': `device-trust-${suffix}`,
      'if-match': registration.updated_at,
    },
    body: JSON.stringify({ trust_level: 'trusted' }),
  }, administratorSession);
  if (trusted.trust_level !== 'trusted') {
    throw new Error(`Console did not trust E2E DeviceRegistration: ${JSON.stringify(trusted)}`);
  }
  deviceId = String(trusted.id);
  return keys.privateKey;
}

async function approveFromMobile(privateKey, approval) {
  const command = {
    approvalId: approval.approvalId,
    expectedVersion: approval.version,
    deviceId,
    decision: 'approve',
    respondedAt: Date.now(),
  };
  const issuedAt = Date.now();
  const proof = { workspaceId, command };
  const authentication = {
    issuedAt,
    signature: await sign(privateKey, proof, 'praxis-trusted-approval-v1', issuedAt),
  };
  const result = await control(
    `/v1/workspaces/${encodeURIComponent(workspaceId)}/approvals/${encodeURIComponent(approval.approvalId)}/resolve`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...proof, authentication }),
    },
  );
  if (!['accepted', 'already_resolved'].includes(result.outcome)) {
    throw new Error(`Mobile approval failed: ${JSON.stringify(result)}`);
  }
}

class MobileEventMonitor {
  constructor(privateKey) {
    this.privateKey = privateKey;
    this.afterSequence = 0;
    this.events = [];
    this.approved = new Set();
    this.pendingApprovals = new Map();
    this.approvalsEnabled = false;
  }

  async approve(approval) {
    if (this.approved.has(approval.approvalId)) return;
    await approveFromMobile(this.privateKey, approval);
    this.approved.add(approval.approvalId);
    this.pendingApprovals.delete(approval.approvalId);
  }

  async enableApprovals() {
    this.approvalsEnabled = true;
    for (const approval of [...this.pendingApprovals.values()]) await this.approve(approval);
  }

  async poll() {
    const query = new URLSearchParams({ afterSequence: String(this.afterSequence), limit: '200' });
    const batch = await runtime(
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/events?${query}`,
    );
    let expected = this.afterSequence + 1;
    for (const event of batch.events) {
      if (event.sequence !== expected) {
        throw new Error(`Mobile event gap: expected ${expected}, received ${event.sequence}`);
      }
      expected += 1;
      this.events.push(event);
      if (event.data.event === 'approval_requested') {
        const approval = event.data.payload;
        this.pendingApprovals.set(approval.approvalId, approval);
        if (this.approvalsEnabled) await this.approve(approval);
      }
    }
    this.afterSequence = batch.lastSequence;
  }

  async waitFor(predicate, label) {
    for (;;) {
      const existing = this.events.find(predicate);
      if (existing) return existing;
      ensureWithinDeadline(label);
      await this.poll();
      await delay(300);
    }
  }
}

async function replayEvents(label, initialSequence = 0) {
  let afterSequence = initialSequence;
  const events = [];
  for (;;) {
    const query = new URLSearchParams({ afterSequence: String(afterSequence), limit: '200' });
    const batch = await runtime(
      `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/events?${query}`,
    );
    let expected = afterSequence + 1;
    for (const event of batch.events) {
      if (event.sequence !== expected) {
        throw new Error(`${label} event gap: expected ${expected}, received ${event.sequence}`);
      }
      expected += 1;
      events.push(event);
    }
    afterSequence = batch.lastSequence;
    if (!batch.hasMore) return events;
  }
}

async function provisionEngineer() {
  const users = await console('/api/identity/users', {}, administratorSession);
  const administrator = users.find(user =>
    user.user_id === administratorSession.user.user_id ||
    user.email === administratorSession.user.email,
  );
  const organizationId = administrator?.org_id?.trim();
  if (!organizationId) {
    throw new Error('The Console administrator must belong to an organization before engineer acceptance');
  }

  const engineerUserId = `engineer_e2e_${suffix}`;
  const engineer = await console('/api/identity/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      user_id: engineerUserId,
      name: 'Domainry E2E Engineer',
      email: engineerLogin,
      account_type: 'human',
      org_id: organizationId,
      worker_type: 'employee',
      locale: 'zh-CN',
      timezone: 'Asia/Shanghai',
      status: 'active',
    }),
  }, administratorSession);
  if (!engineer.initial_password) throw new Error('Identity did not issue the engineer initial password');

  const roles = await console(
    `/api/identity/users/${encodeURIComponent(engineerUserId)}/assignable-roles`,
    {},
    administratorSession,
  );
  const engineerRole = roles.find(role =>
    role.key === 'engineer' || role.role_key === 'engineer' || role.role_id === 'engineer',
  );
  if (!engineerRole?.role_id) {
    throw new Error(`Identity did not expose an assignable engineer role: ${JSON.stringify(roles)}`);
  }
  const assignmentPath = `/api/identity/users/${encodeURIComponent(engineerUserId)}/role-assignments`;
  const assignments = await consoleResponse(assignmentPath, {}, administratorSession);
  const expectedHash = assignments.headers.get('x-resource-hash')?.trim();
  if (!expectedHash) throw new Error('Identity did not return the role assignment resource hash');
  await console(assignmentPath, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'builder-task-id': `domainry-console.role-assignment.e2e-${suffix}`,
      'idempotency-key': `role-assignment-${suffix}`,
      'expected-schema-hash': expectedHash,
    },
    body: JSON.stringify({
      role_id: engineerRole.role_id,
      grant_reason: 'Domainry engineering closed-loop acceptance',
    }),
  }, administratorSession);

  let session = await login(engineerLogin, engineer.initial_password);
  if (session.must_change_password) {
    await requestJson(`${consoleUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.access_token}`,
        'content-type': 'application/json',
        'x-tenant-id': session.tenant_id,
        'x-domainry-product-surface': 'engineer_workspace',
        'idempotency-key': `engineer-password-${suffix}`,
      },
      body: JSON.stringify({
        current_password: engineer.initial_password,
        new_password: engineerPassword,
      }),
    });
    session = await login(engineerLogin, engineerPassword);
  }
  if (session.default_role !== 'engineer') {
    throw new Error(`Engineer login resolved unexpected default role ${session.default_role}`);
  }
  return { session, organizationId, engineerUserId };
}

async function provisionModelAndBudget({ organizationId, engineerUserId }) {
  const secret = providerSecrets
    ? await source('secret/secrets', {
      name: `Domainry E2E Provider ${suffix}`,
      kind: 'api_key',
      scope: { purpose: 'model_provider' },
      value: JSON.stringify(providerSecrets),
    })
    : null;
  const model = await source('model/models', {
    key: `domainry-e2e-${suffix}`,
    display_name: 'Domainry E2E Model',
    provider,
    provider_model: providerModel,
    protocol: providerProtocol,
    credential_secret_id: secret?.secret_id ?? '',
    context_window: positiveInteger(process.env.DOMAINRY_E2E_CONTEXT_WINDOW ?? '128000'),
    max_output_tokens: positiveInteger(process.env.DOMAINRY_E2E_MAX_OUTPUT_TOKENS ?? '8192'),
    input_micros_per_million: Number.parseInt(process.env.DOMAINRY_E2E_INPUT_MICROS ?? '0', 10),
    output_micros_per_million: Number.parseInt(process.env.DOMAINRY_E2E_OUTPUT_MICROS ?? '0', 10),
    params: {},
    capabilities: { tools: true, vision: false, reasoning: false },
  });
  await source('model/policies', {
    name: `Domainry E2E Engineer Policy ${suffix}`,
    scope: { organization_id: organizationId, user_id: engineerUserId, role: 'engineer' },
    priority: 1000,
    allowed_model_ids: [model.model_id],
    preferred_model_ids: [model.model_id],
    allowed_providers: [provider],
    allowed_protocols: [providerProtocol],
  });
  const budget = await source('usage/budgets', {
    name: `Domainry E2E Budget ${suffix}`,
    period: 'monthly',
    limit_micros: 100000000,
    alert_threshold_basis_points: 8000,
    hard_limit: true,
    scope: {
      organization_id: organizationId,
      user_id: engineerUserId,
      role: 'engineer',
      model_id: model.model_id,
    },
  });
  return { modelId: model.model_id, budgetId: budget.budget_id };
}

async function provisionEnvironment({ node, organizationId, modelId, budgetId }) {
  const providerUrl = new URL(gitProviderEndpoint);
  if (providerUrl.protocol !== 'https:' || providerUrl.username || providerUrl.password || providerUrl.search || providerUrl.hash) {
    throw new Error('DOMAINRY_E2E_GIT_PROVIDER_ENDPOINT must be a credential-free HTTPS URL');
  }
  const repositoryPath = repositoryUrl.pathname.replace(/^\/+/, '').replace(/\.git\/?$/, '');
  if (!repositoryPath) throw new Error('DOMAINRY_E2E_REPOSITORY_CLONE_URL must include a repository path');
  const gitProviderConnectionId = `git_provider_e2e_${suffix}`;
  const repositoryBindingId = `repository_e2e_${suffix}`;
  const environmentBlueprintId = `blueprint_e2e_${suffix}`;
  const environmentId = `environment_e2e_${suffix}`;
  const providerKind = repositoryUrl.hostname === 'github.com'
    ? 'github'
    : repositoryUrl.hostname === 'gitlab.com' ? 'gitlab' : 'generic';

  await control('/v1/git-provider-connections', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      gitProviderConnectionId,
      tenantId: '',
      organizationId,
      displayName: 'Domainry E2E Public Git',
      provider: providerKind,
      endpoint: providerUrl.origin,
      credentialSecretId: null,
    }),
  });
  await control('/v1/repository-bindings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      repositoryBindingId,
      tenantId: '',
      organizationId,
      displayName: 'Domainry E2E Repository',
      gitProviderConnectionId,
      repositoryPath,
      cloneUrl: repositoryCloneUrl,
      defaultBranch: repositoryBranch,
      workspacePolicy: { maxEnvironmentsPerUser: 3 },
    }),
  });
  await control('/v1/environment-blueprints', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      environmentBlueprintId,
      version: 1,
      tenantId: '',
      organizationId,
      displayName: 'Domainry E2E Blueprint',
      repositoryBindingId,
      resources: {
        cpuMillis: 1000,
        memoryBytes: 2147483648,
        workspaceDiskBytes: 0,
        pidsLimit: 512,
      },
      codingAgentProvider,
      codingAgentMode: 'approve',
      requestedModelId: modelId,
      toolIds: [],
      networkPolicy: 'runtime_default',
      persistencePolicy: 'persistent_workspace',
      autoSleepAfterSeconds: null,
      createdByUserId: '',
    }),
  });
  const environment = await control('/v1/environments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      environmentId,
      tenantId: '',
      organizationId,
      ownerUserId: '',
      ownerRole: '',
      displayName: 'Domainry E2E Environment',
      environmentBlueprintId,
      blueprintVersion: 1,
      budgetId,
      preferredNodeId: node.nodeId,
    }),
  });
  if (!environment.workspaceId) {
    throw new Error(`Control did not create a Workspace for the Environment: ${JSON.stringify(environment)}`);
  }
  if (environment.repositoryBindingId !== repositoryBindingId) {
    throw new Error('Environment did not retain its RepositoryBinding');
  }
  workspaceId = environment.workspaceId;
  return environment;
}

async function waitForUsage(sessionId, runId) {
  for (;;) {
    ensureWithinDeadline('Usage ledger settlement');
    const ledger = await console('/api/sources/usage/ledger?limit=500', {}, administratorSession);
    const event = ledger.items.find(item =>
      item.scope?.workspace_id === workspaceId && item.session_id === sessionId && item.run_id === runId,
    );
    if (event) return event;
    await delay(500);
  }
}

async function waitForAudit(engineerUserId) {
  const query = new URLSearchParams({
    page_size: '100',
    object_key: 'identity_user',
    record_id: engineerUserId,
    event: 'identity_user_role_assigned',
  });
  for (;;) {
    ensureWithinDeadline('Identity role assignment audit');
    const page = await console(`/api/audit/governance/events?${query}`, {}, administratorSession);
    const event = page.items.find(item =>
      item.record_id === engineerUserId && item.event === 'identity_user_role_assigned',
    );
    if (event) return event;
    await delay(500);
  }
}

async function waitForSessionIndex(sessionId, runId) {
  for (;;) {
    ensureWithinDeadline('Control SessionIndex projection');
    const page = await control('/v1/session-index');
    const indexed = page.items.find(item => item.sessionId === sessionId);
    if (
      indexed?.lastRunId === runId &&
      indexed.status === 'idle' &&
      indexed.usageReference === `usage-ledger:run=${runId}`
    ) return indexed;
    if (indexed?.status === 'failed') {
      throw new Error(`Control projected a failed SessionIndex: ${JSON.stringify(indexed)}`);
    }
    await delay(500);
  }
}

async function main() {
  const health = await fetch(`${consoleUrl}/ready`, { cache: 'no-store' });
  if (!health.ok) throw new Error(`Console health failed (${health.status}): ${await health.text()}`);
  administratorSession = await login(consoleLogin, consolePassword);
  const engineer = await provisionEngineer();
  consoleSession = engineer.session;
  const mobilePrivateKey = await registerMobileDevice();
  const configuration = await control('/v1/config');
  const configuredProtocol = [
    configuration.protocolVersion.major,
    configuration.protocolVersion.minor,
    configuration.protocolVersion.patch,
  ].join('.');
  if (configuredProtocol !== PRAXIS_PROTOCOL_VERSION) {
    throw new Error(
      `expected Praxis protocol ${PRAXIS_PROTOCOL_VERSION}, received ${configuredProtocol}`,
    );
  }
  let node;
  for (;;) {
    ensureWithinDeadline('online Node');
    const nodes = await control('/v1/nodes');
    node = nodes.items.find(item => item.status === 'online' || item.status === 'busy');
    if (node) break;
    await delay(500);
  }
  const modelAndBudget = await provisionModelAndBudget(engineer);
  const environment = await provisionEnvironment({ node, ...engineer, ...modelAndBudget });
  const start = await workspaceCommand({
    command: 'start',
    params: { commandId: `command_start_${suffix}`, workspaceId },
  });
  if (start.result !== 'accepted') throw new Error(`Workspace start failed: ${JSON.stringify(start)}`);
  const readyBeforeRestart = await waitForWorkspaceStatus('ready');

  const repository = await runtime(`/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/terminal`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      command: "git remote get-url origin && git rev-parse --abbrev-ref HEAD",
      cwd: '',
      timeoutSeconds: 30,
    }),
  });
  if (repository.exitCode !== 0) {
    throw new Error(`Runtime did not bootstrap the Environment repository: ${JSON.stringify(repository)}`);
  }
  const [clonedUrl, clonedBranch] = repository.stdout.trim().split(/\r?\n/);
  if (clonedUrl !== repositoryCloneUrl || clonedBranch !== repositoryBranch) {
    throw new Error(`Runtime cloned an unexpected repository revision: ${repository.stdout}`);
  }

  const mobile = new MobileEventMonitor(mobilePrivateKey);
  const sessionOperation = runtime(`/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Domainry local acceptance', tags: { acceptance: 'local' } }),
  });
  const session = await completeCodingAgentAuthentication(sessionOperation);
  const sessionId = String(session.sessionId);
  const conversationContext = await control(
    `/v1/workspaces/${encodeURIComponent(workspaceId)}/conversation-context`,
  );
  const promptOutcome = runtime(
    `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions/${encodeURIComponent(sessionId)}/runs`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messageId: `msg_${suffix}`,
        conversationContext: conversationContext.token,
        content: [
        {
          type: 'text',
          text: 'Use the developer tools to create /workspace/domainry-e2e.txt with exactly DOMAINRY_E2E_OK followed by one newline. Do not modify any other file. Then finish.',
        },
        ],
      }),
    },
  );

  const created = await Promise.race([
    mobile.waitFor(
      event => event.data.event === 'run_created' && event.sessionId === sessionId,
      'Run creation',
    ),
    promptOutcome.then(() => new Promise(() => {})),
  ]);
  const runId = created.data.payload.runId;
  await mobile.enableApprovals();

  const terminal = await mobile.waitFor(
    event =>
      event.data.event === 'run_status_changed' &&
      event.data.payload.runId === runId &&
      ['completed', 'failed', 'cancelled'].includes(event.data.payload.current),
    'durable Run completion after Desktop disconnect',
  );
  await promptOutcome;
  if (terminal.data.payload.current !== 'completed') {
    throw new Error(`Run ended as ${terminal.data.payload.current}: ${JSON.stringify(terminal.data.payload.error)}`);
  }
  if (mobile.approved.size === 0) {
    throw new Error('Run completed without the approval required by the Environment Blueprint codingAgentMode');
  }
  const usage = await waitForUsage(sessionId, runId);
  const audit = await waitForAudit(engineer.engineerUserId);
  const indexedSession = await waitForSessionIndex(sessionId, runId);
  if (indexedSession.workspaceId !== workspaceId || indexedSession.lastRunId !== runId) {
    throw new Error(`Control did not persist the SessionIndex projection: ${JSON.stringify(indexedSession)}`);
  }
  const desktopCatchUp = await replayEvents('Desktop reconnect', created.sequence);
  if (
    !desktopCatchUp.some(
      event =>
        event.data.event === 'run_status_changed' &&
        event.data.payload.runId === runId &&
        event.data.payload.current === 'completed',
    )
  ) {
    throw new Error('Desktop reconnect did not recover the completed Run from event_seq');
  }

  const fileBeforeRestart = await runtime(
    `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/file?${new URLSearchParams({ path: 'domainry-e2e.txt' })}`,
  );
  if (fileBeforeRestart.content.trim() !== 'DOMAINRY_E2E_OK') {
    throw new Error(`Agent produced unexpected file content: ${JSON.stringify(fileBeforeRestart)}`);
  }
  const diff = await runtime(`/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/diff`);
  if (!diff.patch.includes('domainry-e2e.txt') || !diff.patch.includes('DOMAINRY_E2E_OK')) {
    throw new Error('Workspace diff does not contain the Agent change');
  }
  const gitStatus = await runtime(`/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/git`);
  const changedPaths = [...new Set(gitStatus.changes.map(change => change.path))];
  if (changedPaths.length !== 1 || changedPaths[0] !== 'domainry-e2e.txt') {
    throw new Error(`Agent modified unexpected Workspace paths: ${JSON.stringify(changedPaths)}`);
  }

  const stop = await workspaceCommand({
    command: 'stop',
    params: { commandId: `command_stop_${suffix}`, workspaceId },
  });
  if (stop.result !== 'accepted') throw new Error(`Workspace stop failed: ${JSON.stringify(stop)}`);
  await waitForWorkspaceStatus('stopped');
  const restart = await workspaceCommand({
    command: 'start',
    params: { commandId: `command_restart_${suffix}`, workspaceId },
  });
  if (restart.result !== 'accepted') throw new Error(`Workspace restart failed: ${JSON.stringify(restart)}`);
  const readyAfterRestart = await waitForWorkspaceStatus('ready');
  if (readyAfterRestart.activeRuntimeId !== readyBeforeRestart.activeRuntimeId) {
    throw new Error('Runtime identity changed during a stop/start restart');
  }

  const fileAfterRestart = await runtime(
    `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/file?${new URLSearchParams({ path: 'domainry-e2e.txt' })}`,
  );
  if (fileAfterRestart.content !== fileBeforeRestart.content) {
    throw new Error('Workspace file did not survive Runtime restart');
  }
  const sessions = await runtime(
    `/praxis/v1/workspaces/${encodeURIComponent(workspaceId)}/sessions`,
  );
  if (!sessions.sessions.some(item => String(item.sessionId) === sessionId)) {
    throw new Error('HTTP Session did not survive Runtime restart');
  }

  const desktopReplay = await replayEvents('Desktop');
  const mobileReplay = await replayEvents('Mobile');
  if (JSON.stringify(desktopReplay) !== JSON.stringify(mobileReplay)) {
    throw new Error('Desktop and Mobile event replays are not identical');
  }
  if (!desktopReplay.some(event => event.data.event === 'approval_resolved')) {
    throw new Error('Event Log does not contain the Mobile approval resolution');
  }

  process.stdout.write(`${JSON.stringify({
    outcome: 'passed',
    workspaceId,
    environmentId: environment.environmentId,
    repositoryBindingId: environment.repositoryBindingId,
    runtimeId: readyAfterRestart.activeRuntimeId,
    sessionId,
    runId,
    usageEventId: usage.event_id,
    auditEventId: audit.audit_event_id,
    sessionIndexStatus: indexedSession.status,
    modelId: modelAndBudget.modelId,
    budgetId: modelAndBudget.budgetId,
    approvals: mobile.approved.size,
    events: desktopReplay.length,
    durationMs: Date.now() - startedAt,
  }, null, 2)}\n`);
}

main().catch(error => {
  process.stderr.write(`Domainry local E2E failed for ${workspaceId}: ${error.stack ?? error}\n`);
  process.exitCode = 1;
});
