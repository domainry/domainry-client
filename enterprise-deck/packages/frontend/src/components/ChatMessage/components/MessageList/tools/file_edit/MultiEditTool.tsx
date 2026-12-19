import React from 'react';

import { ToolPropsForName } from '../../hooks/helpers';
import { type DiffResult } from './DiffCount';
import { FileToolBase } from './FileToolBase';
import { diffLines } from './utils';

const MultiEditTool: React.FC<ToolPropsForName<'file_edit_parallel'>> = ({ tool }) => {
  const filePath = tool.toolInput?.file_path ?? '';
  const edits = Array.isArray(tool.toolInput?.edit_list) ? tool.toolInput.edit_list : [];
  const original = edits.map(edit => edit.old_string).join('\n');
  const modified = edits.map(edit => edit.new_string).join('\n');
  const computeDiff = React.useCallback((): DiffResult | undefined => {
    if (edits.length === 0) return undefined;
    let insertions = 0;
    let deletions = 0;
    for (const edit of edits) {
      const { added, removed } = diffLines(edit.old_string, edit.new_string);
      insertions += added.length;
      deletions += removed.length;
    }
    return insertions > 0 || deletions > 0 ? { insertions, deletions } : undefined;
  }, [edits]);

  return (
    <FileToolBase
      filePath={filePath}
      tool={tool}
      computeDiff={computeDiff}
      original={original}
      modified={modified}
    />
  );
};

export default MultiEditTool;
