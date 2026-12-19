import { Trans } from '@lingui/react/macro';

import { appController } from '@/models/AppController';

interface ByokSubagentGuidanceProps {
  className?: string;
  variant?: 'section' | 'tooltip';
  idPrefix?: string;
}

export const ByokSubagentGuidance = ({
  className,
  variant = 'section',
  idPrefix = '',
}: ByokSubagentGuidanceProps) => {
  if (variant === 'tooltip') {
    return (
      <p className={className}>
        <Trans>
          You can configure your API key in the dialog or subagent. Built-in features like smart
          suggestions and automatic compression don’t support API keys.
        </Trans>
      </p>
    );
  }

  return (
    <p className={className}>
      <Trans>You can configure your API key in the dialog or settings → </Trans>
      <button
        type='button'
        className='underline underline-offset-[4px] [text-decoration-skip-ink:none] transition-colors hover:text-black-clear-85-v2'
        onClick={() => appController.openSettings('subagent')}
       data-testid={`${idPrefix}byok-subagent-guidance-button-subagent`}>
        <Trans>Subagent</Trans>
      </button>
      <Trans>
        . Built-in features like smart suggestions and automatic compression don’t support API keys.
      </Trans>
    </p>
  );
};
