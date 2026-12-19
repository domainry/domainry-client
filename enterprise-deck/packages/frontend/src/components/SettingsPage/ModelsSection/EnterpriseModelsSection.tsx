import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Card, CardBody } from '@verdent/design';
import { Button } from '@verdent/design/v2';
import type { AgentModel } from '@verdent/main/types';

import { getModelIconByModelId } from '../../../utils/modelIconMapping';

interface EnterpriseModelsSectionProps {
  models: AgentModel[];
  origin?: string;
  canLoadModels: boolean;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function endpointLabel(origin?: string): string {
  if (!origin) return '';
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

function formatTokenCount(tokens: number | undefined, locale: string): string | null {
  if (!tokens) return null;
  if (tokens >= 1_000_000 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000}M`;
  if (tokens >= 1_000 && tokens % 1_000 === 0) return `${tokens / 1_000}K`;
  return tokens.toLocaleString(locale);
}

export function EnterpriseModelsSection({
  models,
  origin,
  canLoadModels,
  loading,
  error,
  onRefresh,
}: EnterpriseModelsSectionProps) {
  const { i18n } = useLingui();
  const enterpriseEndpoint = endpointLabel(origin);

  return (
    <section className='flex flex-col gap-2.5' data-testid='enterprise-models-section'>
      <div className='flex items-center justify-between gap-3 pr-5'>
        <h3 className='min-w-0 flex-1 truncate text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
          <Trans>Verdent Enterprise</Trans>
          {enterpriseEndpoint ? ` · ${enterpriseEndpoint}` : ''}
        </h3>
        <Button
          aria-label={t`Refresh Enterprise models`}
          variant='ghost'
          size={24}
          isLoading={loading}
          isDisabled={!canLoadModels || loading}
          onPress={onRefresh}
        >
          <Trans>Refresh models</Trans>
        </Button>
      </div>

      {error && (
        <div
          role='alert'
          className='rounded-[10px] border border-status-error-error-clear-20-v2 bg-status-error-error-clear-6-v2 px-4 py-3 text-[13px] leading-5 text-status-error-error-v2'
        >
          {error}
        </div>
      )}

      {!canLoadModels ? (
        <div className='rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white px-5 py-6 text-center dark:bg-black-clear-4-v2'>
          <div className='text-sm font-semibold leading-[22px] text-black-clear-65-v2'>
            <Trans>Sign in to Verdent Enterprise to load models.</Trans>
          </div>
          <div className='mt-1 text-xs leading-[18px] text-black-clear-35-v2'>
            <Trans>The model catalog and provider credentials are managed by your Enterprise server.</Trans>
          </div>
        </div>
      ) : loading && models.length === 0 ? (
        <div className='rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white px-5 py-6 text-center text-sm text-black-clear-45-v2 dark:bg-black-clear-4-v2'>
          <Trans>Loading Enterprise models…</Trans>
        </div>
      ) : models.length === 0 ? (
        <div className='rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white px-5 py-6 text-center dark:bg-black-clear-4-v2'>
          <div className='text-sm font-semibold leading-[22px] text-black-clear-65-v2'>
            <Trans>No Enterprise models are available.</Trans>
          </div>
          <div className='mt-1 text-xs leading-[18px] text-black-clear-35-v2'>
            <Trans>Ask your Enterprise administrator to publish a model route.</Trans>
          </div>
        </div>
      ) : (
        <Card
          className='!rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'
          shadow='none'
        >
          <CardBody className='p-0'>
            {models.map((model, index) => {
              const ModelIcon = getModelIconByModelId(model.key, model.icon);
              const maxOutputTokens = formatTokenCount(
                model.defaultMaxOutputTokens,
                i18n.locale,
              );
              return (
                <div key={model.key}>
                  {index > 0 && (
                    <div className='mx-5 h-0 border-t-[0.5px] border-black-clear-8-v2' />
                  )}
                  <div className='flex items-center gap-3 px-5 py-3'>
                    <ModelIcon className='size-4 shrink-0' />
                    <div className='min-w-0 flex-1'>
                      <div className='truncate text-sm font-normal leading-[22px] text-black-clear-85-v2'>
                        {model.label}
                      </div>
                      {model.description && (
                        <p className='line-clamp-2 text-xs leading-[18px] text-black-clear-35-v2'>
                          {model.description}
                        </p>
                      )}
                    </div>
                    <div className='flex shrink-0 items-center gap-2 text-[11px] leading-4 text-black-clear-45-v2'>
                      {model.providerLabel && (
                        <span className='rounded bg-black-clear-4-v2 px-1.5 py-0.5'>
                          {model.providerLabel === 'Enterprise' ? (
                            <Trans>Enterprise</Trans>
                          ) : (
                            model.providerLabel
                          )}
                        </span>
                      )}
                      {model.contextWindow && (
                        <span>
                          <Trans>Context</Trans> {model.contextWindow}
                        </span>
                      )}
                      {maxOutputTokens && (
                        <span>
                          <Trans>Output</Trans> {maxOutputTokens}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}
    </section>
  );
}
