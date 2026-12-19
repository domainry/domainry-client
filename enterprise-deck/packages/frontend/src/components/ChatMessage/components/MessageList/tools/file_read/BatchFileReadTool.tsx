import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { useMemoizedFn } from 'ahooks';
import React, { useMemo } from 'react';

import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { useSkillMetadataOpenability } from '@/components/ChatMessage/hooks/useSkillMetadataOpenability';
import { FileIcon } from '@/components/FileIcon';
import { ToolIcon } from '@/components/ToolIcon/ToolIcon';

import { ExpandableListItem, ExpandableListTool } from '../../common';
import { ToolPropsForName } from '../../hooks/helpers';

const BatchFileReadTool: React.FC<ToolPropsForName<'batch_file_read'>> = React.memo(({ tool }) => {
  useLingui();
  const { project, workspace } = useChatMessageContext();
  const basePath = workspace.path;
  const toolStatus = tool.toolStatus;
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

  const files = useMemo<string[]>(() => {
    const raw = (tool.toolInput as { requests?: unknown } | undefined)?.requests;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(item => {
        if (typeof item.file === 'string') return item.file;
        if (typeof (item as { path?: unknown }).path === 'string')
          return (item as { path: string }).path;
        if (typeof (item as { file_path?: unknown }).file_path === 'string')
          return (item as { file_path: string }).file_path;
        return '';
      })
      .filter(f => !!f);
  }, [tool.toolInput]);

  const openFileInEditor = useMemoizedFn((filePath: string) => {
    project?.activeSessionLayout.openFileEditorTab(filePath, undefined, undefined, {
      fileTreeVisible: false,
    });
  });

  const getRelativeDisplay = useMemoizedFn((filePath: string) => {
    if (!basePath) return filePath;
    if (filePath.startsWith(basePath)) {
      const rel = filePath.slice(basePath.length).replace(/^[\\/]+/, '');
      return rel || filePath;
    }
    return filePath;
  });

  const list: ExpandableListItem[] = useMemo(() => {
    return files.map(file => {
      const fileName = file.split('/').pop() || file;
      const relPath = getRelativeDisplay(file);
      const canOpenFile = openability.canOpenFile(file);
      return {
        icon: <FileIcon path={file} isDirectory={false} size={14} />,
        title: fileName,
        tooltip: relPath,
        clickable: canOpenFile,
        onClick: canOpenFile
          ? async () => {
              if (await openability.ensureCanOpenFile(file)) {
                openFileInEditor(file);
              }
            }
          : undefined,
      };
    });
  }, [files, getRelativeDisplay, openFileInEditor, openability]);

  const renderLabel = (status: typeof toolStatus) => {
    const displayFiles = files.map(getRelativeDisplay).join(', ');
    if (status === 'streaming' || status === 'calling') {
      return displayFiles ? t`Reading ${displayFiles}…` : t`Reading files…`;
    }
    if (status === 'error') {
      return displayFiles ? t`Failed to read ${displayFiles}` : t`Failed to read files`;
    }
    if (!displayFiles) {
      return t`Read files`;
    }
    return t`Read ${displayFiles}`;
  };

  return (
    <ExpandableListTool
      toolStatus={toolStatus}
      defaultIcon={<ToolIcon toolName='file_read' className='size-[14px]' />}
      renderLabel={renderLabel}
      list={list}
      ellipsisDirection='left'
    />
  );
});

export default BatchFileReadTool;
