import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { joinPathSegments } from '../../utils/filePath';

interface PdfViewerTabProps {
  projectId: number;
  filePath: string;
  isDarkMode?: boolean;
}

export const PdfViewerTab: React.FC<PdfViewerTabProps> = observer(({ projectId, filePath }) => {
  useLingui();
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const project = appController.getProject(projectId);

  const effectiveProjectPath = project?.activeWorkspace?.path ?? project?.path;

  useEffect(() => {
    if (!effectiveProjectPath) {
      setError(t`No active project or workspace`);
      setLoading(false);
      return;
    }

    const fullPath = joinPathSegments(effectiveProjectPath, filePath);
    const fileUrl = `file://${fullPath.replace(/\\/g, '/')}`;
    setPdfUrl(fileUrl);
  }, [effectiveProjectPath, filePath]);

  const handleLoad = useCallback(() => {
    setLoading(false);
    setError(null);
  }, []);

  const handleError = useCallback(() => {
    setError(t`Failed to load PDF file`);
    setLoading(false);
  }, []);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview) return;

    webview.addEventListener('dom-ready', handleLoad);
    webview.addEventListener('did-fail-load', handleError);

    return () => {
      webview.removeEventListener('dom-ready', handleLoad);
      webview.removeEventListener('did-fail-load', handleError);
    };
  }, [handleLoad, handleError, pdfUrl]);

  if (loading) {
    return (
      <div className='flex items-center justify-center h-full'>
        <div className='text-default-400'>
          <Trans>Loading PDF…</Trans>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className='flex items-center justify-center h-full'>
        <div className='text-danger-500'>{error}</div>
      </div>
    );
  }

  return (
    <div className='h-full flex flex-col'>
      {pdfUrl && <webview ref={webviewRef} src={pdfUrl} className='flex-1 w-full' />}
    </div>
  );
});
