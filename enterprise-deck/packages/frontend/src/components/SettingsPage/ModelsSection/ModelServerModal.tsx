import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { DEFAULT_MODEL_SERVER_URL } from '@verdent/core/services/Configuration/modelServerDefaults';
import { Button, Input, Modal } from '@verdent/design/v2';
import type { ByokProviderCatalogEntry, ByokProviderConfig, ByokSaveProviderInput } from '@verdent/main/types';
import { ProviderSelect } from './ApiKeyModal';
import { useModelServerForm } from './useModelServerForm';

interface ModelServerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: ByokSaveProviderInput) => Promise<void>;
  provider: ByokProviderConfig | null;
  catalog: ByokProviderCatalogEntry[];
  isDisabled?: boolean;
}

export function ModelServerModal({ isOpen, onClose, onSubmit, provider, catalog, isDisabled }: ModelServerModalProps) {
  useLingui();
  const { name, setName, baseUrl, setBaseUrl, type, setType, apiKey, setApiKey,
    models, error, loadingKey, keyReadFailed, setKeyReadFailed, busy, invalidate, testConnection, save
  } = useModelServerForm({ isOpen, provider, onSubmit });
  const disabled = isDisabled || busy || loadingKey;
  const protocols = catalog.map(entry => ({ ...entry, label: entry.type === 'openai' ? 'OpenAI 兼容' : entry.label }));
  return (
    <Modal isOpen={isOpen} onOpenChange={open => !open && !busy && onClose()}
      header={provider ? t`配置模型服务` : t`添加模型服务`} confirmText={t`保存并同步`} cancelText={t`Cancel`}
      onConfirm={save} onCancel={() => !busy && onClose()} showCloseButton
      className='w-[400px] max-w-[calc(100vw-24px)] max-h-[480px] overflow-y-auto rounded-[12px]'
      cancelButtonProps={{ variant: 'outline', isDisabled: busy }} confirmButtonProps={{ variant: 'brand', isLoading: busy, isDisabled: disabled || keyReadFailed || !baseUrl.trim() }}>
      <div className='flex flex-col gap-4 pt-5'>
        <div className='flex flex-col gap-2'>
          <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2'>{t`配置名称`}</label>
          <Input aria-label={t`配置名称`} value={name} onValueChange={setName} isDisabled={disabled} />
        </div>
        <div className='flex flex-col gap-2'>
          <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2'>{t`服务地址`}</label>
          <Input aria-label={t`服务地址`} value={baseUrl} placeholder={DEFAULT_MODEL_SERVER_URL} onValueChange={value => { invalidate(); setBaseUrl(value); }} isDisabled={disabled} />
        </div>
        <div className='flex flex-col gap-2'>
          <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2'>{t`接口协议`}</label>
          <ProviderSelect catalog={protocols} value={type} onChange={value => { invalidate(); setType(value); }} isDisabled={disabled} />
        </div>
        <div className='flex flex-col gap-2'>
          <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2'>{t`API key (optional)`}</label>
          <Input aria-label={t`API key (optional)`} type='password' value={apiKey} onValueChange={value => { invalidate(); setKeyReadFailed(false); setApiKey(value); }} isDisabled={disabled} />
        </div>
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>{t`从此服务自动获取模型列表。新模型自动加入，已关闭的模型保持关闭；无鉴权服务可留空 API Key。`}</p>
        <Button variant='outline' size={32} onPress={() => void testConnection()} isDisabled={disabled || !baseUrl.trim()}>{t`测试连接并获取模型`}</Button>
        {models && <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>{models.length ? models.map(model => model.modelId).join('、') : t`连接成功，服务器暂无可用对话模型。`}</p>}
        {error && <p role='alert' className='text-[12px] leading-[18px] text-status-error-error-v2'>{error}</p>}
      </div>
    </Modal>
  );
}
