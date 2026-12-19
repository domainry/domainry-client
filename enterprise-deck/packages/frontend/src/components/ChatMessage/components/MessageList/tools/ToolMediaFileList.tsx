import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ImageIcon, VideoIcon } from '@verdent/design/icons';
import React, { useCallback, useRef, useState } from 'react';

import { appViewModel } from '@/components/AppViewModel';
import { FileIcon } from '@/components/FileIcon';
import { LeftEllipsis } from '@/components/LeftEllipsis';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import ShinyText from '@/components/ShinyText';
import { ipcService } from '@/services/IPCService';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { useOpenToolFile } from '../hooks/useOpenToolFile';

export interface ToolMediaFile {
  base64?: string;
  fileName?: string;
  loading?: boolean;
  mimeType?: string;
  path?: string;
  url?: string;
}

interface ToolMediaFileListProps {
  files: ToolMediaFile[];
}

const MIME_EXTENSION: Record<string, string> = {
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

const IMAGE_EXTENSIONS = new Set(['gif', 'jpeg', 'jpg', 'png', 'webp']);
const VIDEO_EXTENSIONS = new Set(['mov', 'mp4', 'webm']);

type MediaKind = 'image' | 'video';

function getMediaKind(file: ToolMediaFile, fileName: string): MediaKind | null {
  const mimeType = file.mimeType?.toLowerCase();
  if (mimeType?.startsWith('image/')) return 'image';
  if (mimeType?.startsWith('video/')) return 'video';

  const extension = fileName.split('.').pop()?.toLowerCase();
  if (!extension) return null;
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (VIDEO_EXTENSIONS.has(extension)) return 'video';
  return null;
}

function fileNameFromSource(file: ToolMediaFile, index: number): string {
  if (file.fileName?.trim()) return file.fileName.trim();
  const source = file.path ?? file.url;
  if (source) {
    try {
      const pathname = source.includes('://') ? new URL(source).pathname : source;
      const candidate = decodeURIComponent(pathname.split(/[/\\]/).pop() ?? '').trim();
      if (candidate) return candidate;
    } catch {
      const candidate = source.split(/[/\\]/).pop()?.trim();
      if (candidate) return candidate;
    }
  }
  const extension = MIME_EXTENSION[file.mimeType ?? ''] ?? 'bin';
  return `tool-media-${index + 1}.${extension}`;
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

const ToolMediaFileRow: React.FC<{ file: ToolMediaFile; index: number }> = React.memo(
  ({ file, index }) => {
    useLingui();
    const { openUrlPreview, project, workspace } = useChatMessageContext();
    const fileName = fileNameFromSource(file, index);
    const mediaKind = getMediaKind(file, fileName);
    const { canOpenFile, openFile } = useOpenToolFile(file.path);
    const savedPathRef = useRef<string | null>(null);
    const [opening, setOpening] = useState(false);
    const isClickable = Boolean((file.path && canOpenFile) || file.url || file.base64);

    const handleOpen = useCallback(async () => {
      if (!isClickable || opening) return;
      setOpening(true);
      try {
        if (file.path) {
          await openFile();
          return;
        }
        if (file.url) {
          const options = {
            url: file.url,
            title: fileName,
            projectRef: { source: project.sourceKind, projectId: project.id },
          };
          if (openUrlPreview) openUrlPreview(options);
          else openUrlInPreview(options);
          return;
        }
        if (!file.base64) return;

        const savedPath =
          savedPathRef.current ??
          (await ipcService.file.saveBase64ToTemp(file.base64, fileName, project.id));
        savedPathRef.current = savedPath;
        await workspace.layout.openFileEditorTab(savedPath, undefined, undefined, {
          fileTreeVisible: false,
        });
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to preview file`, normalizeError(error));
      } finally {
        setOpening(false);
      }
    }, [
      file.base64,
      file.path,
      file.url,
      fileName,
      isClickable,
      openFile,
      openUrlPreview,
      opening,
      project.id,
      project.sourceKind,
      workspace.layout,
    ]);

    return (
      <button
        type='button'
        disabled={!isClickable || opening}
        onClick={() => void handleOpen()}
        className='group flex w-full min-w-0 items-center gap-1 rounded px-0 text-left text-black-clear-45-v2 transition-colors hover:text-black-clear-65-v2 disabled:cursor-default disabled:hover:text-black-clear-45-v2'
        style={{
          minHeight: 'calc(20px + var(--tool-row-block-padding, 4px) * 2)',
          paddingBlock: 'var(--tool-row-block-padding, 4px)',
        }}
        aria-label={t`Preview ${fileName}`}
      >
        {mediaKind === 'image' ? (
          <ImageIcon size={14} className='shrink-0' />
        ) : mediaKind === 'video' ? (
          <VideoIcon size={14} className='shrink-0' />
        ) : (
          <FileIcon path={fileName} isDirectory={false} size={14} className='shrink-0' />
        )}
        <LeftEllipsis
          tooltip={file.path ?? file.url ?? fileName}
          className='min-w-0 flex-1 text-[14px] leading-5'
        >
          {file.loading ? <ShinyText>{fileName}</ShinyText> : fileName}
        </LeftEllipsis>
      </button>
    );
  },
);

export const ToolMediaFileList: React.FC<ToolMediaFileListProps> = React.memo(({ files }) => {
  if (files.length === 0) return null;
  return (
    <div className='flex min-w-0 flex-col' data-testid='tool-media-file-list'>
      {files.map((file, index) => (
        <ToolMediaFileRow
          key={`${file.path ?? file.url ?? file.fileName ?? file.mimeType ?? 'media'}-${index}`}
          file={file}
          index={index}
        />
      ))}
    </div>
  );
});
