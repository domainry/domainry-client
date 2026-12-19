import React from 'react';
import { type ApplyPatchOperation, parseApplyPatchInput } from '@verdent/shared/functions';

import { ToolPropsForName } from '../../hooks/helpers';
import { extractDiffContent } from './apply_patch/extractDiffStats';
import { type DiffResult } from './DiffCount';
import { FileToolBase } from './FileToolBase';

type ApplyPatchToolMessage = ToolPropsForName<'apply_patch'>['tool'];
const EMPTY_DIFF = (): DiffResult | undefined => undefined;

const ApplyPatchOperationRow = React.memo(function ApplyPatchOperationRow({
  operation,
  tool,
}: {
  operation: ApplyPatchOperation;
  tool: ApplyPatchToolMessage;
}) {
  const diffContent = React.useMemo(
    () => extractDiffContent(operation.diff ?? '', operation.type),
    [operation.diff, operation.type],
  );
  const computeDiff = React.useCallback((): DiffResult | undefined => {
    if (operation.type === 'delete_file') {
      return { insertions: 0, deletions: 0, isDelete: true };
    }
    if (diffContent.insertions === 0 && diffContent.deletions === 0) return undefined;
    return {
      insertions: diffContent.insertions,
      deletions: diffContent.deletions,
      isNew: operation.type === 'create_file',
    };
  }, [diffContent, operation.type]);

  return (
    <FileToolBase
      filePath={operation.path}
      tool={tool}
      computeDiff={computeDiff}
      original={diffContent.oldString}
      modified={diffContent.newString}
    />
  );
});

const ApplyPatchTool: React.FC<ToolPropsForName<'apply_patch'>> = React.memo(({ tool }) => {
  const patchOperations = React.useMemo(() => {
    if (!tool.toolInput) {
      return [];
    }
    try {
      if ('type' in tool.toolInput && 'path' in tool.toolInput) {
        return parseApplyPatchInput(
          tool.toolInput as Parameters<typeof parseApplyPatchInput>[0],
        );
      }
      if ('input' in tool.toolInput) {
        return parseApplyPatchInput(tool.toolInput.input);
      }
      return [];
    } catch {
      return [];
    }
  }, [tool.toolInput]);

  if (patchOperations.length === 0) {
    const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
    if (!isLoading) return null;

    return (
      <FileToolBase
        filePath=''
        tool={tool}
        computeDiff={EMPTY_DIFF}
        original=''
        modified=''
      />
    );
  }

  return (
    <div className='flex flex-col gap-1'>
      {patchOperations.map((operation, index) => (
        <ApplyPatchOperationRow
          key={`${operation.type}:${operation.path}:${index}`}
          operation={operation}
          tool={tool}
        />
      ))}
    </div>
  );
});

export default ApplyPatchTool;
