import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import { TerminalIcon } from '@verdent/design/icons';
import React, { useState } from 'react';

import ShinyText from '@/components/ShinyText';
import { ExpandableWithHeader } from '../../common/ExpandableWithHeader';
import { ToolPropsForName } from '../../hooks/helpers';
import BashTool, { BashToolCard } from './BashTool';

type Operation = 'execute' | 'status' | 'stop' | 'output' | 'input' | 'list';

const getOperationLabels = (): Record<
  Exclude<Operation, 'execute'>,
  { loading: string; done: string }
> => ({
  status: { loading: t`Checking Terminal`, done: t`Checked Terminal` },
  stop: { loading: t`Stopping Terminal`, done: t`Stopped Terminal` },
  output: { loading: t`Reading terminal output…`, done: t`Read terminal output` },
  input: { loading: t`Interacting with terminal…`, done: t`Interacted with terminal` },
  list: { loading: t`Listing Terminals`, done: t`Listed Terminals` },
});

const BashBackgroundTool: React.FC<ToolPropsForName<'bash_background'>> = React.memo(({ tool }) => {
  useLingui();
  const [expanded, setExpanded] = useState(false);
  const operation = tool.toolInput?.operation as Operation | undefined;
  const command = tool.toolInput?.command || operation || tool.toolInput?.session_id;
  const isLoading = tool.toolStatus === 'calling' || tool.toolStatus === 'streaming';

  const bashToolProps = {
    tool: {
      ...tool,
      toolInput: { command },
    },
  } as unknown as ToolPropsForName<'bash'>;

  if (operation === 'execute') {
    return <BashTool {...bashToolProps} />;
  }

  const operationLabels = getOperationLabels();
  const labels = operation ? operationLabels[operation] : null;
  if (!labels) {
    return <BashTool {...bashToolProps} />;
  }

  return (
    <ExpandableWithHeader
      defaultIcon={<TerminalIcon className='w-[13px] h-[13px]' />}
      renderLabel={() =>
        isLoading ? (
          <ShinyText>
            {labels.loading}
          </ShinyText>
        ) : (
          labels.done
        )
      }
      expanded={expanded}
      onExpandChange={setExpanded}
    >
      <div className='mt-2'>
        <BashToolCard {...bashToolProps} hideCopyButton />
      </div>
    </ExpandableWithHeader>
  );
});

export default BashBackgroundTool;
