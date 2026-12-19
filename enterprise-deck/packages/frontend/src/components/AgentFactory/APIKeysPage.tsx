import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';
import { Copy, Key, Plus, Trash2 } from 'lucide-react';
import { Button } from '@verdent/design';

import { buildAgentFactoryHeaders } from '../../services/agentFactoryAccess';
import { resolveIntegrationBaseUrl } from '../../utils/integrationBaseUrl';
import { appController } from '../../models/AppController';
import { toastController } from '@/components/Toast';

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

interface ApiResponse<T> {
  data?: T;
}

function formatTimestamp(seconds: number) {
  if (!seconds) return 'Never';
  return new Date(seconds * 1000).toLocaleString();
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

export const APIKeysPage = observer(() => {
  const { request } = useIntegrationApi();
  const [apiKeys, setApiKeys] = useState<APIKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [createdKey, setCreatedKey] = useState<CreatedAPIKeyRecord | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyPurpose, setNewKeyPurpose] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchKeys = useCallback(async () => {
    try {
      const json = await request<APIKeyRecord[]>('/api/v1/api-keys');
      setApiKeys((json?.data || []) as APIKeyRecord[]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const handleCreate = async () => {
    if (!newKeyName.trim()) {
      toastController.error({ title: t`Name is required` });
      return;
    }
    setCreating(true);
    try {
      const json = await request<CreatedAPIKeyRecord>('/api/v1/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim(), purpose: newKeyPurpose.trim() }),
      });
      if (json?.data) {
        setCreatedKey(json.data);
        // Cache the plaintext key locally so the HTTP API Playground can reuse
        // it later (the server never returns the plaintext again).
        try {
          localStorage.setItem(`agent_factory_api_key_${json.data.id}`, json.data.api_key);
        } catch {
          // ignore storage failures (private mode, quota, etc.)
        }
        setShowCreateForm(false);
        setNewKeyName('');
        setNewKeyPurpose('');
        fetchKeys();
      }
    } catch (e: any) {
      toastController.error({ title: e.message || t`Failed to create API key` });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await request(`/api/v1/api-keys/${id}`, { method: 'DELETE' });
      try {
        localStorage.removeItem(`agent_factory_api_key_${id}`);
      } catch {
        // ignore
      }
      toastController.success({ title: t`API key deleted` });
      fetchKeys();
    } catch (e: any) {
      toastController.error({ title: e.message || t`Failed to delete API key` });
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toastController.success({ title: t`Copied` });
  };

  return (
    <div className="flex flex-col gap-6 p-6 max-w-[900px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-text-primary-v2">
            <Trans>API Keys</Trans>
          </h2>
          <p className="text-sm text-text-secondary-v2 mt-1">
            <Trans>Manage API keys for authenticating HTTP API requests to your agents.</Trans>
          </p>
        </div>
        <Button
          color="primary"
          size="sm"
          startContent={<Plus size={14} />}
          onPress={() => setShowCreateForm(true)}
        >
          <Trans>Create key</Trans>
        </Button>
      </div>

      {/* Created Key Banner */}
      {createdKey && (
        <div className="rounded-lg border border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800 p-4">
          <p className="text-sm font-medium text-green-800 dark:text-green-200 mb-2">
            <Trans>API key created! Copy it now — it won't be shown again.</Trans>
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-white dark:bg-black/20 rounded px-3 py-2 border">
              {createdKey.api_key}
            </code>
            <button
              type="button"
              onClick={() => copyToClipboard(createdKey.api_key)}
              className="p-2 rounded-md hover:bg-green-100 dark:hover:bg-green-800"
            >
              <Copy size={14} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCreatedKey(null)}
            className="text-xs text-green-700 dark:text-green-300 mt-2 hover:underline"
          >
            <Trans>Dismiss</Trans>
          </button>
        </div>
      )}

      {/* Create Form */}
      {showCreateForm && (
        <div className="rounded-lg border border-border-clear-10-v2 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-text-primary-v2">
            <Trans>Create new API key</Trans>
          </h3>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-text-secondary-v2">Name *</label>
            <input
              type="text"
              value={newKeyName}
              onChange={e => setNewKeyName(e.target.value)}
              placeholder={t`e.g. Production API Key`}
              className="rounded-md border border-border-clear-10-v2 bg-background-primary-v2 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-text-secondary-v2">Purpose</label>
            <input
              type="text"
              value={newKeyPurpose}
              onChange={e => setNewKeyPurpose(e.target.value)}
              placeholder={t`Optional description`}
              className="rounded-md border border-border-clear-10-v2 bg-background-primary-v2 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Button
              color="primary"
              size="sm"
              isLoading={creating}
              onPress={handleCreate}
            >
              {creating ? t`Creating…` : t`Create`}
            </Button>
            <Button
              variant="bordered"
              size="sm"
              onPress={() => setShowCreateForm(false)}
            >
              <Trans>Cancel</Trans>
            </Button>
          </div>
        </div>
      )}

      {/* Keys Table */}
      {loading ? (
        <div className="text-sm text-text-secondary-v2 py-8 text-center">
          <Trans>Loading…</Trans>
        </div>
      ) : apiKeys.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Key size={36} className="text-text-tertiary-v2 mb-3" />
          <p className="text-sm text-text-secondary-v2">
            <Trans>No API keys yet. Create one to start using the HTTP API.</Trans>
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-border-clear-10-v2 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-background-secondary-v2 text-text-secondary-v2">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Name</th>
                <th className="text-left px-4 py-2 font-medium">Key Prefix</th>
                <th className="text-left px-4 py-2 font-medium">Purpose</th>
                <th className="text-left px-4 py-2 font-medium">Created</th>
                <th className="text-left px-4 py-2 font-medium">Last Used</th>
                <th className="text-right px-4 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-clear-10-v2">
              {apiKeys.map(key => (
                <tr key={key.id} className="hover:bg-background-hover-v2">
                  <td className="px-4 py-3 font-medium text-text-primary-v2">{key.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-text-secondary-v2">{key.key_prefix}...</td>
                  <td className="px-4 py-3 text-text-secondary-v2">{key.purpose || '—'}</td>
                  <td className="px-4 py-3 text-text-secondary-v2 text-xs">{formatTimestamp(key.create_time)}</td>
                  <td className="px-4 py-3 text-text-secondary-v2 text-xs">{formatTimestamp(key.last_used_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(key.id)}
                      className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500"
                      title={t`Delete`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
