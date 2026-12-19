import { Trans } from '@lingui/react/macro';
import type { AgentModel } from '@verdent/main/types';
import { getCliModelProviderLabel } from './cliModelPresentation';
import { formatCliBadge } from './modelDisplayName';

interface CliModelSummaryProps {
  model: AgentModel;
}

export function CliModelSummary({ model }: CliModelSummaryProps) {
  const cliAgentName = model.cliAgentDisplayName;
  const providerName = getCliModelProviderLabel(model);
  const badgeLabel = formatCliBadge(cliAgentName);

  return (
    <>
      <h3 className='flex items-center gap-[4px] text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
        <span className='truncate'>{model.label}</span>
        {badgeLabel && (
          <span className='inline-flex h-[14px] shrink-0 items-center justify-center rounded-[4px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[14px] text-black-clear-35-v2 whitespace-nowrap'>
            {badgeLabel}
          </span>
        )}
      </h3>
      <div className='mt-[2px] flex flex-col gap-[4px] text-[12px] leading-[18px] text-black-clear-45-v2'>
        <p>
          <Trans>Runs on your own CLI. Billed by the provider, not from your credits.</Trans>
        </p>
        {providerName && <p>Provider: {providerName}</p>}
      </div>
    </>
  );
}
