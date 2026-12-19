import { t } from '@lingui/core/macro';
import type { ComposioIntegrationItem } from '@verdent/shared';

import { appViewModel } from '@/components/AppViewModel';
import { integrationApi } from '@/components/SettingsPage/pluginConstants';
import { ipcEvent } from '@/services/IPCService';
import {
  isNextPromptPluginUsable,
  NextPromptPluginAuthorizationController,
} from './NextPromptPluginAuthorizationController';

const CONNECTION_POLL_INTERVAL_MS = 1_000;
const FALLBACK_AUTHORIZATION_TIMEOUT_MS = 30_000;

function createAbortError(): Error {
  const error = new Error('Next prompt plugin authorization was superseded');
  error.name = 'AbortError';
  return error;
}

export async function findIntegrationByPluginId(
  pluginId: string,
): Promise<ComposioIntegrationItem | undefined> {
  const integrations = await integrationApi.getCachedCatalog();
  return integrations.find(item => item.toolkitSlug === pluginId);
}

export function waitForIntegrationConnected(
  pluginId: string,
  expiresAt: string,
  signal: AbortSignal,
): Promise<ComposioIntegrationItem> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let checking = false;
    const expiryTimestamp = Date.parse(expiresAt);
    const timeoutMs = Number.isFinite(expiryTimestamp)
      ? Math.max(0, expiryTimestamp - Date.now())
      : FALLBACK_AUTHORIZATION_TIMEOUT_MS;
    let pollTimer: ReturnType<typeof setInterval>;
    let expiryTimer: ReturnType<typeof setTimeout>;
    let removeIntegrationListener: () => void;

    const finish = (error?: unknown, plugin?: ComposioIntegrationItem) => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(expiryTimer);
      removeIntegrationListener();
      window.removeEventListener('focus', check);
      signal.removeEventListener('abort', handleAbort);
      if (error) {
        reject(error);
      } else if (plugin) {
        resolve(plugin);
      }
    };

    const check = async () => {
      if (settled || checking) return;
      checking = true;
      try {
        const plugin = await findIntegrationByPluginId(pluginId);
        if (plugin && isNextPromptPluginUsable(plugin)) finish(undefined, plugin);
      } catch {
        // A transient catalog failure should not end an in-progress OAuth flow.
      } finally {
        checking = false;
      }
    };

    const handleAbort = () => finish(createAbortError());
    removeIntegrationListener = ipcEvent.on('integration:changed', () => {
      void check();
    });
    pollTimer = setInterval(() => {
      void check();
    }, CONNECTION_POLL_INTERVAL_MS);
    expiryTimer = setTimeout(() => {
      finish(new Error(`Authorization for ${pluginId} did not complete before expiry`));
    }, timeoutMs);

    window.addEventListener('focus', check);
    signal.addEventListener('abort', handleAbort, { once: true });
    if (signal.aborted) {
      handleAbort();
      return;
    }
    void check();
  });
}

export const nextPromptPluginAuthorizationController =
  new NextPromptPluginAuthorizationController({
    findPlugin: findIntegrationByPluginId,
    activateAndRefresh: (pluginId, activationScope) =>
      integrationApi.activateAndRefresh(pluginId, activationScope),
    connect: input => integrationApi.connect(input),
    waitForConnected: waitForIntegrationConnected,
    reportError: error => appViewModel.showErrorToast(t`Connector authorization failed`, error),
    createRequestId: () => crypto.randomUUID(),
  });
