import React from 'react';
import type { PreviewTaskScript } from '@verdent/main/types';

import { useAddToChatOptional } from '../../../components/AddToChat';
import { Tooltip } from '@verdent/design/v2';
import {
  getTaskFlowScriptIssue,
  handleTaskFlowScript,
} from '../../../components/HomePage/taskFlowScripts';

export function stripTagPrefix(label: string): string {
  return label.replace(/^(?:project|task|session|branch|git|diff|commit):\s*/i, '').trim() || label;
}

export function useTaskflowScriptClickHandler() {
  const addToChat = useAddToChatOptional();
  const scriptDeps = React.useMemo(
    () => ({ insertText: addToChat?.insertText.bind(addToChat) }),
    [addToChat],
  );
  const handleClick = React.useCallback(
    (script: PreviewTaskScript) => {
      handleTaskFlowScript(null, script, scriptDeps);
    },
    [scriptDeps],
  );

  return handleClick;
}

export function wrapWithTaskflowTooltip(
  node: React.ReactElement,
  script?: PreviewTaskScript,
  description?: string,
) {
  const tooltipContent =
    (script ? getTaskFlowScriptIssue(script) : null) ?? description ?? script?.description;
  if (!tooltipContent) {
    return node;
  }

  return (
    <Tooltip content={tooltipContent} placement='top' delay={200}>
      {node}
    </Tooltip>
  );
}
