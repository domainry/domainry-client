import type { MarkdownPreviewTab } from '@verdent/shared';
import { ipcService } from '../../../../services/IPCService';
import { joinPathSegments } from '../../../../utils/filePath';
import { extractFirstH1 } from '../../../../utils/planHelpers';
import { MarkdownPreviewTab as MarkdownPreviewComponent } from '../../MarkdownPreviewTab';
import type { TabDescriptor } from '../types';
import { getFileNameFromPath } from '../utils';

interface MarkdownPreviewParams {
  path?: string;
  content?: string;
  tempId?: number;
  displayName?: string;
}

export const markdownPreviewTabDescriptor: TabDescriptor<
  MarkdownPreviewTab,
  MarkdownPreviewParams
> = {
  type: 'markdown-preview',

  getId: params => {
    if (params.path) return `markdown-preview:${params.path}`;
    return `markdown-preview:untitled:${params.tempId}`;
  },

  create: async (params, ctx) => {
    let markdown = '';

    if (params.path) {
      const effectiveBase = ctx.workingDir;
      const fullPath = joinPathSegments(effectiveBase, params.path);
      try {
        markdown = await (ctx.transport ?? ipcService).file.readFile(ctx.projectId, fullPath);
      } catch (error) {
        console.error('Failed to load markdown file:', error);
        markdown = '';
      }
    } else {
      markdown = params.content || '';
    }

    const title = extractFirstH1(markdown) || params.displayName || 'Untitled';
    const fileName = params.path ? getFileNameFromPath(params.path) : title;

    return {
      type: 'markdown-preview',
      id: markdownPreviewTabDescriptor.getId(params),
      filePath: params.path,
      title,
      fileName,
      markdown,
      isDirty: false,
    };
  },

  Component: MarkdownPreviewComponent,

  capabilities: {
    canSave: false,
    showFileIcon: false,
    canDrag: true,
    showWarningIcon: tab => {
      if (tab.type !== 'markdown-preview') return false;
      return !!(tab as MarkdownPreviewTab).isUnavailable;
    },
  },
};
