import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { appController } from '@/models/AppController';
import {
  ClaudeCodeCliAgentCard,
  CodexCliAgentCard,
  OpenCodeCliAgentCard,
  PiCliAgentCard,
} from './cliAgents/CliAgentCards';

interface CliAgentSectionProps {
  focusToken?: number;
}

export const CliAgentSection = observer(({ focusToken }: CliAgentSectionProps) => {
  const configuredCliAgents = appController.settings?.cliAgents ?? {};
  const configuredEntries = (['codex', 'claudeCode', 'pi', 'openCode'] as const)
    .filter(agentId => configuredCliAgents[agentId] !== undefined)
    .map(agentId => ({
      id: agentId,
      kind: 'configured' as const,
    }));
  const visibleCliAgents = configuredEntries;
  const hasVisibleCliAgents = visibleCliAgents.length > 0;

  useEffect(() => {
    if (!focusToken) return;
    document.getElementById('cli-agent-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [focusToken]);

  return (
    <div id='cli-agent-section' className='space-y-3'>
      {hasVisibleCliAgents ? (
        <div className='space-y-6'>
          {visibleCliAgents.map(entry => {
            switch (entry.id) {
              case 'codex':
                return <CodexCliAgentCard key={entry.id} />;
              case 'claudeCode':
                return <ClaudeCodeCliAgentCard key={entry.id} />;
              case 'pi':
                return <PiCliAgentCard key={entry.id} />;
              case 'openCode':
                return <OpenCodeCliAgentCard key={entry.id} />;
            }
          })}
        </div>
      ) : (
        <div className='flex flex-col items-center justify-center gap-1 rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white py-6 dark:bg-black-clear-4-v2'>
          <div className='text-sm font-semibold leading-[22px] text-black-clear-45-v2'>
            <Trans>No CLI agents configured. Add one to begin.</Trans>
          </div>
          <div className='text-xs leading-[18px] text-black-clear-25-v2'>
            <Trans>Click "CLI Agent +" to scan for available agents.</Trans>
          </div>
        </div>
      )}
    </div>
  );
});
