import type React from 'react';

import type { ImageEditorPaneProps } from './ImageEditorPane';
import type { PdfEditorPaneProps } from './PdfEditorPane';

export interface EditorPaneOverrides {
  pdf?: React.ComponentType<PdfEditorPaneProps>;
  image?: React.ComponentType<ImageEditorPaneProps>;
}
