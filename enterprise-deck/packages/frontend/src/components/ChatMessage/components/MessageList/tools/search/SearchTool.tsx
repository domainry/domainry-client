import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { SearchIcon } from '@verdent/design/icons';
import { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { useMemoizedFn } from 'ahooks';
import { Folder } from 'lucide-react';
import React, { useMemo } from 'react';

import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { FileIcon } from '@/components/FileIcon';
import { relativePath } from '@/platform/common/path';
import { ipcService } from '@/services/IPCService';
import {
  explainSearchPattern,
  formatSearchActivity,
} from '@/utils/searchPatternExplain';
import { ExpandableListItem, ExpandableListTool } from '../../common';
import { ToolPropsForName } from '../../hooks/helpers';
import {
  parseGlobResult,
  parseGrepContentResult,
  parseGrepFileResult,
  parseListDirResult,
} from './parsers';

type SearchToolName = 'glob' | 'grep' | 'grep_content' | 'grep_file' | 'list_dir';

const SearchTool: React.FC<ToolPropsForName<SearchToolName>> = React.memo(({ tool }) => {
  const { i18n } = useLingui();
  const { project, workspace } = useChatMessageContext();
  const toolName = tool.toolName;
  const toolStatus = tool.toolStatus;

  const basePath = workspace.path;

  const pattern =
    tool.toolInput && 'pattern' in tool.toolInput ? tool.toolInput.pattern : undefined;
  const regex = tool.toolInput && 'regex' in tool.toolInput ? tool.toolInput.regex : undefined;
  const dirPath =
    tool.toolInput && 'dir_path' in tool.toolInput ? tool.toolInput.dir_path : undefined;
  const query = pattern || regex || dirPath || '';

  const openFileInEditor = useMemoizedFn((filePath: string, lineNumber?: number) => {
    project?.activeSessionLayout.openFileEditorTab(filePath, lineNumber, undefined, {
      fileTreeVisible: false,
    });
  });

  const getRelativeDisplay = useMemoizedFn((filePath: string) => {
    if (!basePath) return filePath;
    return relativePath(basePath, filePath);
  });

  const list: ExpandableListItem[] = useMemo(() => {
    if (!tool.toolResult) return [];

    if (toolName === 'glob') {
      const result = parseGlobResult(tool.toolResult);
      return result.files.map(file => {
        const relPath = getRelativeDisplay(file);
        return {
          icon: <FileIcon path={file} isDirectory={false} size={16} />,
          title: relPath,
          onClick: () => openFileInEditor(file),
        };
      });
    }

    if (toolName === 'grep') {
      const searchPath =
        (tool as AgentWorkingTreeToolCallMessage<'grep'>).toolInput?.path ?? '';
      const contentResult = parseGrepContentResult(searchPath, tool.toolResult);
      if (contentResult.matches.length > 0) {
        return contentResult.matches.map(match => {
          const relPath = getRelativeDisplay(match.filePath);
          const displayTitle = match.filePath
            ? `${relPath} L${match.lineNumber}`
            : `L${match.lineNumber}`;
          return {
            icon: <FileIcon path={match.filePath} isDirectory={false} size={16} />,
            title: displayTitle,
            onClick: () => {
              if (match.filePath) {
                openFileInEditor(match.filePath, match.lineNumber);
              }
            },
          };
        });
      }
      const fileResult = parseGrepFileResult(tool.toolResult);
      return fileResult.files.map(file => {
        const relPath = getRelativeDisplay(file);
        return {
          icon: <FileIcon path={file} isDirectory={false} size={16} />,
          title: relPath,
          onClick: () => openFileInEditor(file),
        };
      });
    }

    if (toolName === 'grep_content') {
      const result = parseGrepContentResult(
        (tool as AgentWorkingTreeToolCallMessage<'grep_content'>).toolInput?.search_path ?? '',
        tool.toolResult,
      );
      return result.matches.map(match => {
        const relPath = getRelativeDisplay(match.filePath);
        const displayTitle = match.filePath
          ? `${relPath} L${match.lineNumber}`
          : `L${match.lineNumber}`;
        return {
          icon: <FileIcon path={match.filePath} isDirectory={false} size={16} />,
          title: displayTitle,
          onClick: () => {
            if (match.filePath) {
              openFileInEditor(match.filePath, match.lineNumber);
            }
          },
        };
      });
    }

    if (toolName === 'grep_file') {
      const result = parseGrepFileResult(tool.toolResult);
      return result.files.map(file => {
        const relPath = getRelativeDisplay(file);
        return {
          icon: <FileIcon path={file} isDirectory={false} size={16} />,
          title: relPath,
          onClick: () => openFileInEditor(file),
        };
      });
    }

    if (toolName === 'list_dir') {
      const result = parseListDirResult(tool.toolResult);
      return result.entries.map(entry => ({
        icon: entry.isDir ? (
          <Folder />
        ) : (
          <FileIcon path={entry.name} isDirectory={false} size={16} />
        ),
        title: entry.name,
        tooltip: entry.isDir ? `${entry.name}/` : entry.name,
        onClick: () => {
          const fullPath = result.directory ? `${result.directory}/${entry.name}` : entry.name;
          if (entry.isDir) {
            ipcService.file.openExternal(fullPath).catch(() => {});
          } else {
            openFileInEditor(fullPath);
          }
        },
      }));
    }

    return [];
  }, [tool, toolName, openFileInEditor, getRelativeDisplay]);

  const renderLabel = (status: typeof toolStatus) => {
    const isLoading = status === 'streaming' || status === 'calling';
    if (toolName === 'list_dir') {
      if (status === 'error') {
        return dirPath ? t`Failed to list files in ${dirPath}` : t`Failed to list files`;
      }
      if (dirPath) {
        return isLoading ? t`Listing files in ${dirPath}…` : t`Listed files in ${dirPath}`;
      }
      return isLoading ? t`Listing files…` : t`Listed files`;
    }
    if (toolName === 'glob') {
      const description = explainSearchPattern(pattern, 'glob');
      if (status === 'error') return formatSearchActivity(description, 'error', i18n.locale);
      if (list.length === 0 && !isLoading) {
        return formatSearchActivity(description, 'empty', i18n.locale);
      }
      return formatSearchActivity(
        description,
        isLoading ? 'loading' : 'success',
        i18n.locale,
      );
    }
    const description = explainSearchPattern(query, 'regex');
    if (status === 'error') return formatSearchActivity(description, 'error', i18n.locale);
    if (list.length === 0 && !isLoading) {
      return formatSearchActivity(description, 'empty', i18n.locale);
    }
    return formatSearchActivity(
      description,
      isLoading ? 'loading' : 'success',
      i18n.locale,
    );
  };

  return (
    <ExpandableListTool
      toolStatus={toolStatus}
      defaultIcon={<SearchIcon />}
      renderLabel={renderLabel}
      list={list}
      ellipsisDirection='left'
    />
  );
});

export default SearchTool;
