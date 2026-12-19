import React from 'react';

import { ToolPropsForName } from '../../hooks/helpers';
import { DiffResult } from './DiffCount';
import { FileToolBase } from './FileToolBase';
import { diffLines } from './utils';

export function computeEditDiff(
  oldString: string | undefined,
  newString: string | undefined,
): DiffResult | undefined {
  if (newString === undefined) return undefined;

  const { added, removed } = diffLines(oldString ?? '', newString);
  const insertions = added.length;
  const deletions = removed.length;

  if (insertions > 0 || deletions > 0) {
    return { insertions, deletions };
  }
  return undefined;
}

export const EditTool: React.FC<ToolPropsForName<'file_edit' | 'file_edit_parallel'>> = React.memo(
  ({ tool }) => {
    const filePath =
      (tool.toolInput && 'file_path' in tool.toolInput ? tool.toolInput.file_path : '') || '';
    const oldStringInput =
      tool.toolInput &&
      'old_string' in tool.toolInput &&
      typeof tool.toolInput.old_string === 'string'
        ? tool.toolInput.old_string
        : undefined;
    const newStringInput =
      tool.toolInput &&
      'new_string' in tool.toolInput &&
      typeof tool.toolInput.new_string === 'string'
        ? tool.toolInput.new_string
        : undefined;
    const oldString = oldStringInput ?? '';
    const newString = newStringInput ?? '';

    const computeDiff = React.useCallback(
      (): DiffResult | undefined => computeEditDiff(oldStringInput, newStringInput),
      [oldStringInput, newStringInput],
    );

    return (
      <FileToolBase
        filePath={filePath}
        tool={tool}
        computeDiff={computeDiff}
        original={oldString}
        modified={newString}
      />
    );
  },
);
