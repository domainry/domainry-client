import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import type { PdfViewerTab } from '@verdent/shared';
import { useTheme } from '../../../ThemeContext';
import { PdfViewerTab as PdfViewerComponent } from '../../PdfViewerTab';
import type { TabComponentProps, TabDescriptor } from '../types';
import { getFileNameFromPath } from '../utils';

interface PdfTabParams {
  path: string;
}

const PdfViewerTabComponent = ({ tab, context }: TabComponentProps<PdfViewerTab>) => {
  useLingui();
  const { theme } = useTheme();
  const isDarkMode = theme === 'dark';

  if (!context.projectId) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>{t`No active project`}</div>
    );
  }

  return (
    <PdfViewerComponent
      projectId={context.projectId}
      filePath={tab.filePath}
      isDarkMode={isDarkMode}
    />
  );
};

export const pdfTabDescriptor: TabDescriptor<PdfViewerTab, PdfTabParams> = {
  type: 'pdf',

  getId: params => params.path,

  create: params => {
    if (!params.path || typeof params.path !== 'string') {
      throw new Error(t`Invalid PDF path parameter`);
    }

    return {
      type: 'pdf',
      id: params.path,
      filePath: params.path,
      fileName: getFileNameFromPath(params.path),
      isDirty: false,
    };
  },

  Component: PdfViewerTabComponent,

  capabilities: {
    canSave: false,
    showFileIcon: true,
    canDrag: true,
  },
};
