import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import type { AgentModel } from '@verdent/main/types';
import { getByokModelProviderLabel } from '@/utils/byokProviderLabel';

interface ByokModelSummaryProps {
  model: AgentModel;
}

export function ByokModelSummary({ model }: ByokModelSummaryProps) {
  useLingui();
  const providerName = getByokModelProviderLabel(model);
  const providerBadgeLabel = providerName ?? t`Custom`;

  return (
    <>
      <h3 className='flex items-center gap-[4px] text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
        <span className='truncate'>{model.label}</span>
        <span className='inline-flex h-[14px] shrink-0 items-center justify-center rounded-[4px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[14px] text-black-clear-35-v2 whitespace-nowrap'>
          {providerBadgeLabel}
        </span>
      </h3>
      <div className='mt-[2px] flex flex-col gap-[4px]'>
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          <Trans>直接连接您配置的模型服务。API Key 可选。</Trans>
        </p>
        {model.teamApiKeySource && (
          <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
            {t`From your ${model.teamApiKeySource.teamName} API configuration`}
          </p>
        )}
        {model.isBasicAdaptation === true && (
          <p className='text-[12px] leading-[18px] text-[#fe8b44]'>
            <Trans>当前模型尚未完成平台适配。上下文窗口将默认为 256K</Trans>
          </p>
        )}
      </div>
    </>
  );
}
