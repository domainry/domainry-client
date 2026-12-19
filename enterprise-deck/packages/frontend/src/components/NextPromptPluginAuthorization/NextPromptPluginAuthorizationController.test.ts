import type {
  ComposioAuthorizeResult,
  ComposioIntegrationItem,
} from '@verdent/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  NextPromptPluginAuthorizationController,
  type NextPromptPluginAuthorizationDependencies,
} from './NextPromptPluginAuthorizationController';

function createPlugin(overrides: Partial<ComposioIntegrationItem> = {}): ComposioIntegrationItem {
  return {
    id: 'slack',
    provider: 'composio',
    toolkitSlug: 'slack',
    displayName: 'Slack',
    description: 'Send messages to Slack',
    defaultPrompt: 'Send a Slack message',
    authRequired: true,
    authStatus: 'not_connected',
    enabled: false,
    available: false,
    toolCount: 3,
    ...overrides,
  };
}

function createAuthorizeResult(): ComposioAuthorizeResult {
  return {
    requiresAuthorization: true,
    attemptId: 'attempt-1',
    redirectUrl: 'https://auth.example/slack',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
}

function createNoAuthAuthorizeResult(): ComposioAuthorizeResult {
  return {
    requiresAuthorization: false,
    connectedAccountId: 'ca_slack',
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

function createController(
  overrides: Partial<NextPromptPluginAuthorizationDependencies> = {},
): {
  controller: NextPromptPluginAuthorizationController;
  dependencies: NextPromptPluginAuthorizationDependencies;
} {
  let requestSequence = 0;
  const dependencies: NextPromptPluginAuthorizationDependencies = {
    findPlugin: vi.fn().mockResolvedValue(createPlugin()),
    activateAndRefresh: vi.fn().mockResolvedValue(undefined),
    connect: vi.fn().mockResolvedValue(createAuthorizeResult()),
    waitForConnected: vi.fn().mockResolvedValue(createPlugin({ authStatus: 'connected' })),
    reportError: vi.fn(),
    createRequestId: () => `request-${++requestSequence}`,
    ...overrides,
  };
  return {
    controller: new NextPromptPluginAuthorizationController(dependencies),
    dependencies,
  };
}

describe('NextPromptPluginAuthorizationController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends prompts without plugins immediately', async () => {
    const { controller, dependencies } = createController();
    const send = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Run the tests',
      onSend: send,
    });

    expect(send).toHaveBeenCalledOnce();
    expect(dependencies.findPlugin).not.toHaveBeenCalled();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('shows one pending banner and expires it after 5 seconds', async () => {
    const { controller } = createController();
    const send = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    expect(controller.getPending('session-1')?.prompt).toBe('Send to Slack');
    vi.advanceTimersByTime(4_999);
    expect(controller.getPending('session-1')).toBeDefined();
    vi.advanceTimersByTime(1);
    expect(controller.getPending('session-1')).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('replaces an untouched banner when another plugin prompt is clicked in the same session', async () => {
    const findPlugin = vi.fn(async (pluginId: string) =>
      createPlugin({
        id: pluginId,
        toolkitSlug: pluginId,
        displayName: pluginId === 'slack' ? 'Slack' : 'Notion',
      }),
    );
    const { controller } = createController({ findPlugin });
    const firstSend = vi.fn();
    const secondSend = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: firstSend,
    });
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Save to Notion',
      pluginId: 'notion',
      onSend: secondSend,
    });

    expect(controller.getPending('session-1')).toMatchObject({
      prompt: 'Save to Notion',
      plugin: { toolkitSlug: 'notion' },
    });
    expect(firstSend).not.toHaveBeenCalled();
    expect(secondSend).not.toHaveBeenCalled();
  });

  it('does not let stale banner cleanup cancel a newer request for the same session', async () => {
    const { controller } = createController();
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send the first message',
      pluginId: 'slack',
      onSend: send,
    });
    const firstRequestId = controller.getPending('session-1')?.requestId;

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send the second message',
      pluginId: 'slack',
      onSend: send,
    });
    if (firstRequestId) controller.cancel('session-1', firstRequestId);

    expect(controller.getPending('session-1')?.prompt).toBe('Send the second message');
  });

  it('skips authorization without sending the prompt', async () => {
    const { controller } = createController();
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    controller.skip('session-1');

    expect(send).not.toHaveBeenCalled();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('waits for real connection, activates the plugin, and sends exactly once', async () => {
    const connected = createDeferred<ComposioIntegrationItem>();
    const { controller, dependencies } = createController({
      waitForConnected: vi.fn(() => connected.promise),
    });
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      projectId: 42,
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    const authentication = controller.authenticate('session-1');
    await vi.waitFor(() => expect(dependencies.connect).toHaveBeenCalledOnce());
    vi.advanceTimersByTime(5_000);
    expect(controller.getPending('session-1')?.status).toBe('authenticating');
    expect(send).not.toHaveBeenCalled();

    connected.resolve(createPlugin({ authStatus: 'connected' }));
    await authentication;

    expect(dependencies.connect).toHaveBeenCalledWith({
      toolkitSlug: 'slack',
      activationScope: { type: 'project', projectId: 42 },
    });
    expect(dependencies.activateAndRefresh).toHaveBeenCalledWith('slack', {
      type: 'project',
      projectId: 42,
    });
    expect(send).toHaveBeenCalledOnce();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('activates and sends immediately when authorize reports that no account is required', async () => {
    const { controller, dependencies } = createController({
      connect: vi.fn().mockResolvedValue(createNoAuthAuthorizeResult()),
    });
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Read Hacker News',
      pluginId: 'slack',
      onSend: send,
    });

    await controller.authenticate('session-1');

    expect(dependencies.waitForConnected).not.toHaveBeenCalled();
    expect(dependencies.activateAndRefresh).toHaveBeenCalledWith('slack');
    expect(send).toHaveBeenCalledOnce();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('shows the authorization banner for a disabled no-auth plugin and still calls authorize', async () => {
    const noAuthPlugin = createPlugin({
      authRequired: false,
      authStatus: 'not_required',
      enabled: false,
      available: false,
    });
    const { controller, dependencies } = createController({
      findPlugin: vi.fn().mockResolvedValue(noAuthPlugin),
      connect: vi.fn().mockResolvedValue(createNoAuthAuthorizeResult()),
    });
    const send = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Read Hacker News',
      pluginId: 'slack',
      onSend: send,
    });

    expect(controller.getPending('session-1')).toMatchObject({
      plugin: { toolkitSlug: 'slack', authRequired: false },
      status: 'idle',
    });
    expect(dependencies.connect).not.toHaveBeenCalled();
    expect(dependencies.activateAndRefresh).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    await controller.authenticate('session-1');

    expect(dependencies.connect).toHaveBeenCalledWith({ toolkitSlug: 'slack' });
    expect(dependencies.waitForConnected).not.toHaveBeenCalled();
    expect(dependencies.activateAndRefresh).toHaveBeenCalledWith('slack');
    expect(send).toHaveBeenCalledOnce();
  });

  it('keeps a no-auth authorization retryable when activation fails', async () => {
    const error = new Error('tool refresh failed');
    const activateAndRefresh = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const { controller, dependencies } = createController({
      connect: vi.fn().mockResolvedValue(createNoAuthAuthorizeResult()),
      activateAndRefresh,
    });
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Read Hacker News',
      pluginId: 'slack',
      onSend: send,
    });

    await controller.authenticate('session-1');

    expect(controller.getPending('session-1')?.status).toBe('failed');
    expect(send).not.toHaveBeenCalled();
    expect(dependencies.reportError).toHaveBeenCalledWith(error);

    await controller.authenticate('session-1');
    expect(send).toHaveBeenCalledOnce();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('allows skip while authentication is still in progress', async () => {
    const connected = createDeferred<ComposioIntegrationItem>();
    const { controller, dependencies } = createController({
      waitForConnected: vi.fn(() => connected.promise),
    });
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });
    const authentication = controller.authenticate('session-1');
    await vi.waitFor(() =>
      expect(controller.getPending('session-1')?.status).toBe('authenticating'),
    );

    controller.skip('session-1');
    connected.resolve(createPlugin({ authStatus: 'connected' }));
    await authentication;

    expect(send).not.toHaveBeenCalled();
    expect(dependencies.activateAndRefresh).not.toHaveBeenCalled();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('uses latest-wins when an older authorization completes later', async () => {
    const firstConnection = createDeferred<ComposioIntegrationItem>();
    const waitForConnected = vi
      .fn()
      .mockImplementationOnce(() => firstConnection.promise)
      .mockResolvedValueOnce(createPlugin({ toolkitSlug: 'notion', authStatus: 'connected' }));
    const findPlugin = vi.fn(async (pluginId: string) =>
      createPlugin({
        id: pluginId,
        toolkitSlug: pluginId,
        displayName: pluginId === 'slack' ? 'Slack' : 'Notion',
      }),
    );
    const { controller } = createController({ waitForConnected, findPlugin });
    const firstSend = vi.fn();
    const secondSend = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: firstSend,
    });
    const firstAuthentication = controller.authenticate('session-1');
    await vi.waitFor(() => expect(waitForConnected).toHaveBeenCalledOnce());

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Save to Notion',
      pluginId: 'notion',
      onSend: secondSend,
    });
    await controller.authenticate('session-1');
    firstConnection.resolve(createPlugin({ authStatus: 'connected' }));
    await firstAuthentication;

    expect(firstSend).not.toHaveBeenCalled();
    expect(secondSend).toHaveBeenCalledOnce();
  });

  it('keeps a failed authorization retryable and never sends on failure', async () => {
    const error = new Error('authorization failed');
    const { controller, dependencies } = createController({
      connect: vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(createAuthorizeResult()),
    });
    const send = vi.fn();
    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    await controller.authenticate('session-1');

    expect(controller.getPending('session-1')?.status).toBe('failed');
    expect(send).not.toHaveBeenCalled();
    expect(dependencies.reportError).toHaveBeenCalledWith(error);

    await controller.authenticate('session-1');
    expect(send).toHaveBeenCalledOnce();
  });

  it('activates and sends an already-authorized plugin without showing a banner', async () => {
    const { controller, dependencies } = createController({
      findPlugin: vi.fn().mockResolvedValue(createPlugin({ authStatus: 'connected' })),
    });
    const send = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    expect(dependencies.activateAndRefresh).toHaveBeenCalledWith('slack');
    expect(send).toHaveBeenCalledOnce();
    expect(controller.getPending('session-1')).toBeUndefined();
  });

  it('sends an already-ready plugin without waiting for a runtime refresh', async () => {
    const { controller, dependencies } = createController({
      findPlugin: vi.fn().mockResolvedValue(
        createPlugin({
          authStatus: 'connected',
          enabled: true,
          available: true,
        }),
      ),
    });
    const send = vi.fn();

    await controller.requestSend({
      sessionId: 'session-1',
      prompt: 'Send to Slack',
      pluginId: 'slack',
      onSend: send,
    });

    expect(dependencies.activateAndRefresh).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledOnce();
    expect(controller.getPending('session-1')).toBeUndefined();
  });
});
