import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { DiffLrIcon, DiffUdIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design/v2';

import { logEditorPanelClick, type EditorPanelPage } from '../../MonacoDiffViewer/logEditorPanel';

export type DiffViewMode = 'side-by-side' | 'inline';

interface DiffEditorToolbarProps {
  filePath?: string;
  viewMode: DiffViewMode;
  onViewModeChange: (mode: DiffViewMode) => void;
  isFullscreen: boolean;
  onFullscreenChange: (fullscreen: boolean) => void;
  onOpenFile?: () => void;
  telemetryPage?: EditorPanelPage;
}

function getFileNameAndDir(filePath: string): { fileName: string; dirPath: string } {
  const parts = filePath.split('/');
  const fileName = parts.pop() || filePath;
  const dirPath = parts.join('/');
  return { fileName, dirPath };
}

export function DiffEditorToolbar({
  filePath,
  viewMode,
  onViewModeChange,
  isFullscreen,
  onFullscreenChange,
  onOpenFile,
  telemetryPage,
}: DiffEditorToolbarProps) {
  useLingui();

  const { fileName } = filePath ? getFileNameAndDir(filePath) : { fileName: '' };

  const handleViewModeChange = (mode: DiffViewMode) => {
    if (telemetryPage) {
      logEditorPanelClick({
        page: telemetryPage,
        target: mode === 'side-by-side' ? 'split_view' : 'unified_view',
      });
    }
    onViewModeChange(mode);
  };

  const handleFullscreenChange = (fullscreen: boolean) => {
    if (telemetryPage) {
      logEditorPanelClick({
        page: telemetryPage,
        target: fullscreen ? 'maximize' : 'minimize',
      });
    }
    onFullscreenChange(fullscreen);
  };

  return (
    <div className='flex items-center gap-2 px-3 py-1.5'>
      {/* Left side: file name and path */}
      <div className='flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden'>
        {filePath && (
          <>
            <span className='text-[13px] font-medium text-black-clear-85-v2 truncate flex-shrink-0'>
              {fileName}
            </span>
            <Tooltip content={t`Open file`} placement='bottom'>
              <button
                type='button'
                onClick={onOpenFile}
                className='text-[12px] text-black-clear-45-v2 truncate cursor-pointer hover:underline hover:text-black-clear-65-v2 transition-colors'
              >
                {filePath}
              </button>
            </Tooltip>
          </>
        )}
      </div>
      {/* Right side: controls */}
      <div className='flex items-center gap-2 flex-shrink-0'>
        <div className='inline-flex items-center border border-black-clear-10-v2 rounded overflow-hidden'>
          <Tooltip content={t`Split view`} placement='bottom'>
            <button
              type='button'
              onClick={() => handleViewModeChange('side-by-side')}
              className={`flex items-center justify-center w-7 h-6 text-[12px] transition-colors ${
                viewMode === 'side-by-side'
                  ? 'bg-black-clear-10-v2 text-black-clear-85-v2'
                  : 'bg-transparent text-black-clear-65-v2 hover:bg-black-clear-6-v2'
              }`}
              aria-pressed={viewMode === 'side-by-side'}
            >
              <DiffLrIcon className='w-3.5 h-3.5' />
            </button>
          </Tooltip>
          <Tooltip content={t`Unified view`} placement='bottom'>
            <button
              type='button'
              onClick={() => handleViewModeChange('inline')}
              className={`flex items-center justify-center w-7 h-6 text-[12px] transition-colors border-l border-black-clear-10-v2 ${
                viewMode === 'inline'
                  ? 'bg-black-clear-10-v2 text-black-clear-85-v2'
                  : 'bg-transparent text-black-clear-65-v2 hover:bg-black-clear-6-v2'
              }`}
              aria-pressed={viewMode === 'inline'}
            >
              <DiffUdIcon className='w-3.5 h-3.5' />
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
