import { relativePath } from '@verdent/shared/utils';
import { useMemo } from 'react';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';

/**
 * Hook to get a shortened relative file path from workspace root
 *
 * Returns:
 * - Relative path (shortened if too long) when file is inside workspace
 * - Absolute path when file is outside workspace
 *
 * @param filePath - The absolute file path
 * @returns Shortened relative path or absolute path
 */
export const useRelativeFilePath = (filePath: string | undefined, streaming: boolean): string => {
  const context = useChatMessageContext();
  const workspace = context.workspace;
  const workspacePath = workspace.path;

  const displayPath = useMemo(() => {
    if (!filePath) return '';

    if (streaming && workspacePath.startsWith(filePath)) {
      return '';
    }

    const relative = relativePath(workspacePath, filePath);

    // If file is outside workspace (path starts with ..), return full path
    if (relative.startsWith('..')) {
      return filePath;
    }

    return relative || filePath;
  }, [filePath, workspacePath, streaming]);

  return displayPath;
};
