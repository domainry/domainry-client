import { t } from '@lingui/core/macro';
import { DEFAULT_MODEL_SERVER_NAME, DEFAULT_MODEL_SERVER_URL } from '@verdent/core/services/Configuration/modelServerDefaults';
import type { ByokCatalogModel, ByokProviderConfig, ByokProviderType, ByokSaveProviderInput } from '@verdent/main/types';
import { useEffect, useRef, useState } from 'react';
import { ipcService } from '../../../services/IPCService';
import { appViewModel } from '../../AppViewModel';

interface ModelServerFormOptions {
  isOpen: boolean;
  provider: ByokProviderConfig | null;
  onSubmit: (input: ByokSaveProviderInput) => Promise<void>;
}

export function useModelServerForm({ isOpen, provider, onSubmit }: ModelServerFormOptions) {
  const [name, setName] = useState(DEFAULT_MODEL_SERVER_NAME);
  const [baseUrl, setBaseUrl] = useState(DEFAULT_MODEL_SERVER_URL);
  const [type, setType] = useState<ByokProviderType>('openai');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<ByokCatalogModel[] | null>(null);
  const [error, setError] = useState<string>();
  const [loadingKey, setLoadingKey] = useState(false);
  const [keyReadFailed, setKeyReadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const request = ++generation.current;
    setName(provider?.name ?? DEFAULT_MODEL_SERVER_NAME);
    setBaseUrl(provider?.baseUrl ?? DEFAULT_MODEL_SERVER_URL);
    setType(provider?.type ?? 'openai');
    setApiKey('');
    setModels(null);
    setError(undefined);
    setKeyReadFailed(false);
    setBusy(false);
    setLoadingKey(Boolean(provider && provider.secretScope !== null));
    if (provider && provider.secretScope !== null) {
      ipcService.byok.getProviderApiKey(provider.id).then(key => {
        if (generation.current !== request) return;
        if (key === null) throw new Error(t`无法读取已保存的 API Key，请重新填写。`);
        setApiKey(key);
        setLoadingKey(false);
      }).catch((reason: unknown) => {
        if (generation.current !== request) return;
        setError(reason instanceof Error ? reason.message : String(reason));
        setKeyReadFailed(true);
        setLoadingKey(false);
      });
    }
    return () => { generation.current += 1; };
  }, [isOpen, provider]);

  const invalidate = () => { generation.current += 1; setModels(null); setError(undefined); setBusy(false); };
  const testConnection = async () => {
    const request = ++generation.current;
    setBusy(true);
    setError(undefined);
    try {
      const discovered = await ipcService.byok.listProviderModelsByKey(type, apiKey.trim(), baseUrl.trim());
      if (generation.current === request) setModels(discovered);
    } catch (reason) {
      if (generation.current === request) setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (generation.current === request) setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit({ id: provider?.id, name, type, apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), autoDiscoverModels: true, modelIds: [] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      appViewModel.showErrorToast(t`模型服务保存失败`, reason);
    } finally { setBusy(false); }
  };
  return { name, setName, baseUrl, setBaseUrl, type, setType, apiKey, setApiKey,
    models, error, loadingKey, keyReadFailed, setKeyReadFailed, busy, invalidate, testConnection, save };
}
