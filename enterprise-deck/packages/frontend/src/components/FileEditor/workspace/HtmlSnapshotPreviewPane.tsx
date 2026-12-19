import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import type { ProjectSourceKind } from '../../../models/projectSource';
import type { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { resolveProjectFilePreviewUrl } from '../../../services/editor/projectFilePreviewUrl';
import { joinPathSegments } from '../../../utils/filePath';
import { FileBreadcrumb } from './FileBreadcrumb';

function escapeHtmlAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

export function buildHtmlSnapshotDataUrl(html: string, fileUrl?: string): string {
  let previewHtml = html;

  if (fileUrl) {
    const baseUrl = new URL('.', fileUrl).toString();
    const baseTag = `<base href="${escapeHtmlAttribute(baseUrl)}">`;
    const headMatch = /<head\b[^>]*>/i.exec(previewHtml);

    if (headMatch?.index !== undefined) {
      const insertionIndex = headMatch.index + headMatch[0].length;
      previewHtml = `${previewHtml.slice(0, insertionIndex)}${baseTag}${previewHtml.slice(insertionIndex)}`;
    } else {
      previewHtml = `${baseTag}${previewHtml}`;
    }
  }

  return `data:text/html;charset=utf-8,${encodeURIComponent(previewHtml)}`;
}

interface HtmlSnapshotPreviewPaneProps {
  input: FileEditorInput;
  projectSource: ProjectSourceKind;
}

export const HtmlSnapshotPreviewPane = observer(
  ({ input, projectSource }: HtmlSnapshotPreviewPaneProps) => {
    useLingui();
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
      let cancelled = false;
      let acquiredModel = false;

      const loadPreview = async () => {
        try {
          const model = await input.resolve();
          acquiredModel = true;
          if (cancelled) {
            input.releaseResources();
            return;
          }

          const fullPath = joinPathSegments(input.workingDir, input.filePath);
          let fileUrl: string | undefined;
          try {
            fileUrl = await resolveProjectFilePreviewUrl({
              filePath: fullPath,
              projectId: input.projectId,
              projectSource,
            });
          } catch {
            // The HTML snapshot remains previewable even when relative assets cannot be resolved.
          }

          if (!cancelled) {
            setPreviewUrl(buildHtmlSnapshotDataUrl(model.content, fileUrl));
          }
        } catch (loadError) {
          if (!cancelled) {
            setError(loadError instanceof Error ? loadError.message : t`Failed to load preview`);
          }
        }
      };

      void loadPreview();

      return () => {
        cancelled = true;
        if (acquiredModel) input.releaseResources();
      };
    }, [input, projectSource]);

    return (
      <div className='flex h-full flex-col overflow-hidden'>
        <FileBreadcrumb filePath={input.filePath} />
        <div className='relative flex-1 overflow-hidden'>
          {error ? (
            <div className='flex h-full items-center justify-center text-xs text-status-error-error-v2'>
              {error}
            </div>
          ) : previewUrl ? (
            <webview className='h-full w-full' src={previewUrl} />
          ) : (
            <div className='flex h-full items-center justify-center text-xs text-black-clear-45-v2'>
              {t`Loading preview…`}
            </div>
          )}
        </div>
      </div>
    );
  },
);

HtmlSnapshotPreviewPane.displayName = 'HtmlSnapshotPreviewPane';
