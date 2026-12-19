import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { CheckIcon, CopyAIcon, OpenFileIcon, ArrowDownAIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { toPosixPath } from '@verdent/shared/utils';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FileIcon } from '../FileIcon';
import type { EditorPanelPage } from './logEditorPanel';
import { logEditorPanelClick } from './logEditorPanel';
import type { DiffEntry } from './types';

interface DiffFileHeaderProps {
  file: DiffEntry;
  isExpanded: boolean;
  onToggleExpansion: (filePath: string, expanded: boolean) => void;
  onOpenFileInEditor?: (filePath: string) => void;
  telemetryPage?: EditorPanelPage;
}

export function DiffFileHeader({
  file,
  isExpanded,
  onToggleExpansion,
  onOpenFileInEditor,
  telemetryPage,
}: DiffFileHeaderProps) {
  useLingui();
  const [isCopied, setIsCopied] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const normalizedPath = toPosixPath(file.path);
  const fileName = normalizedPath.split('/').pop() ?? normalizedPath;
  const parentPath = normalizedPath.includes('/')
    ? normalizedPath.split('/').slice(0, -1).join('/')
    : null;
  const additions = file.additions || 0;
  const deletions = file.deletions || 0;

  const handleCopyPath = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(file.path);
      setIsCopied(true);
      clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setIsCopied(false), 1500);
      if (telemetryPage) {
        logEditorPanelClick({ page: telemetryPage, target: 'copy' });
      }
    } catch (error) {
      console.error('Failed to copy path:', error);
    }
  }, [file.path, telemetryPage]);

  useEffect(() => {
    setIsCopied(false);
    clearTimeout(copyTimeoutRef.current);
    return () => clearTimeout(copyTimeoutRef.current);
  }, [file.path]);

  return (
    <div
      className={`relative flex w-full items-center justify-between bg-[rgba(245,245,245,0)] px-3 py-1 dark:bg-[rgba(22,22,24,0)] ${isExpanded ? 'border-b border-clear-50' : ''}`}
    >
      <button
        type='button'
        onClick={() => onToggleExpansion(file.path, !isExpanded)}
        aria-expanded={isExpanded}
        aria-label={isExpanded ? t`Collapse diff` : t`Expand diff`}
        className='absolute inset-0 z-0 cursor-pointer border-0 bg-transparent p-0 outline-none'
      />
      <div className='pointer-events-none relative z-10 flex min-w-0 flex-1 items-center gap-2 py-1 text-left'>
        <ArrowDownAIcon
          className={`w-4 h-4 transition-transform text-default-400 flex-shrink-0 ${isExpanded ? '' : '-rotate-90'}`}
        />
        <FileIcon path={file.path} isDirectory={false} size={16} className='flex-shrink-0' />
        <div className='flex items-baseline gap-1 min-w-0'>
          <span className='truncate text-[13px] font-medium text-foreground'>{fileName}</span>
          {parentPath && <span className='text-xs text-default-400 truncate'>{parentPath}</span>}
          {additions > 0 && (
            <span className='text-xs font-jetbrains-mono text-base-text-green-v2'>
              +{additions}
            </span>
          )}
          {deletions > 0 && (
            <span className='text-xs font-jetbrains-mono text-base-text-red-v2'>
              -{deletions}
            </span>
          )}
        </div>
      </div>

      <div className='relative z-10 flex flex-shrink-0 items-center gap-1'>
        <IconButton
          icon={
            isCopied ? <CheckIcon className='text-status-success-success-v2' /> : <CopyAIcon />
          }
          size={32}
          tooltip={isCopied ? t`Copied!` : t`Copy path`}
          placement='left'
          onPress={handleCopyPath}
        />
        {onOpenFileInEditor && (
          <IconButton
            icon={<OpenFileIcon />}
            size={32}
            tooltip={t`Open in editor`}
            placement='left'
            onPress={() => onOpenFileInEditor(file.path)}
          />
        )}
      </div>
    </div>
  );
}
