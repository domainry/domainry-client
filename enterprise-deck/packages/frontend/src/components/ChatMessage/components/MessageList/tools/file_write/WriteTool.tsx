import React from 'react';

import { ToolPropsForName } from '../../hooks/helpers';
import { DiffResult } from '../file_edit/DiffCount';
import { FileToolBase } from '../file_edit/FileToolBase';

const WriteTool: React.FC<ToolPropsForName<'file_write'>> = React.memo(({ tool }) => {
  const filePath = tool.toolInput?.file_path || '';
  const content = tool.toolInput?.content || '';

  const computeDiff = React.useCallback((): DiffResult | undefined => {
    if (!content) return undefined;
    const lines = content.split('\n');
    // Trailing newline produces an extra empty element; don't count it as a line
    const lineCount =
      lines.length > 0 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
    return { insertions: lineCount, deletions: 0, isNew: true };
  }, [content]);

  return (
    <FileToolBase
      filePath={filePath}
      tool={tool}
      computeDiff={computeDiff}
      original=''
      modified={content}
    />
  );
});

export default WriteTool;
