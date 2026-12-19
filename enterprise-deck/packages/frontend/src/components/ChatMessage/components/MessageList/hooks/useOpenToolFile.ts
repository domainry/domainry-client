import { useCallback, useMemo } from 'react';

import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { useSkillMetadataOpenability } from '@/components/ChatMessage/hooks/useSkillMetadataOpenability';

export function useOpenToolFile(
  filePath: string | undefined,
  startLine?: number,
  maxLines?: number,
): {
  canOpenFile: boolean;
  openFile(): Promise<void>;
} {
  const { project, workspace } = useChatMessageContext();
  const skillContext = useMemo(
    () => ({
      workspacePath: workspace.path,
      projectId: project.id,
    }),
    [workspace.path, project.type, project.id],
  );
  const openability = useSkillMetadataOpenability(skillContext, {
    transport: project.transport,
    cacheNamespace: project.key,
  });
  const canOpenFile = openability.canOpenFile(filePath);

  const openFile = useCallback(async () => {
    if (!filePath) return;
    const canOpen = await openability.ensureCanOpenFile(filePath);
    if (!canOpen) return;

    const lineNumberEnd =
      startLine !== undefined && maxLines !== undefined
        ? startLine + maxLines - 1
        : undefined;
    await workspace.layout.openFileEditorTab(filePath, startLine, lineNumberEnd, {
      fileTreeVisible: false,
    });
  }, [filePath, maxLines, openability, startLine, workspace.layout]);

  return { canOpenFile, openFile };
}
