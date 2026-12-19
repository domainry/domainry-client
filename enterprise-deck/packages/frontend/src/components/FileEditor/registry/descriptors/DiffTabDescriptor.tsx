import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import type { DiffEditorTab } from '@verdent/shared';
import { GitDiffTab } from '../../GitDiffTab';
import type { TabComponentProps, TabDescriptor } from '../types';
import { getFileNameFromPath } from '../utils';

interface DiffTabParams {
  path: string;
  staged: boolean;
}

const DiffEditorTabComponent = ({ tab, context }: TabComponentProps<DiffEditorTab>) => {
  useLingui();

  if (!context.projectId) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>{t`No active project`}</div>
    );
  }

  return <GitDiffTab projectId={context.projectId} filePath={tab.filePath} staged={tab.staged} />;
};

export const diffTabDescriptor: TabDescriptor<DiffEditorTab, DiffTabParams> = {
  type: 'diff',

  getId: params => `diff:${params.path}:${params.staged ? 'staged' : 'unstaged'}`,

  create: params => {
    if (!params.path || typeof params.path !== 'string') {
      throw new Error(t`Invalid diff path parameter`);
    }

    const fileName = getFileNameFromPath(params.path);
    const diffLabel = params.staged ? t`Index` : t`Working Tree`;

    return {
      type: 'diff',
      id: `diff:${params.path}:${params.staged ? 'staged' : 'unstaged'}`,
      filePath: params.path,
      fileName: `${fileName} (${diffLabel})`,
      staged: params.staged,
      isDirty: false,
    };
  },

  Component: DiffEditorTabComponent,

  capabilities: {
    canSave: false,
    showFileIcon: true,
    canDrag: true,
  },
};
