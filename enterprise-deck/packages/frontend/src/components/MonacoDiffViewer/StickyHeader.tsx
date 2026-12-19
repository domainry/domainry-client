/** Sticky file header for the native-scroll diff viewer. */

import React from 'react';
import { DiffFileHeader } from './DiffFileHeader';
import { DIFF_FILE_FRAME_CLASS_NAME } from './diffFileHeaderStyles';
import type { DiffEntry } from './types';
import type { EditorPanelPage } from './logEditorPanel';

export interface StickyHeaderProps {
  currentTopFile: DiffEntry | undefined;
  onToggleExpansion: (filePath: string) => void;
  onOpenFileInEditor?: (filePath: string) => void;
  telemetryPage?: EditorPanelPage;
}

export const StickyHeader: React.FC<StickyHeaderProps> = ({
  currentTopFile,
  onToggleExpansion,
  onOpenFileInEditor,
  telemetryPage,
}) => {
  if (!currentTopFile) return null;

  return (
    <div className='absolute top-0 left-0 right-0 z-10 px-3 bg-background-deck-module-background-v2'>
      <div className={`${DIFF_FILE_FRAME_CLASS_NAME} border-border-clear-10-6-v2`}>
        <DiffFileHeader
          file={currentTopFile}
          isExpanded
          onToggleExpansion={onToggleExpansion}
          onOpenFileInEditor={onOpenFileInEditor}
          telemetryPage={telemetryPage}
        />
      </div>
    </div>
  );
};
