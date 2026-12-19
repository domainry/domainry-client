import {
  CopyAIcon,
  DownloadPlanWindowIcon,
  EnlargeIcon,
  ExpandLargeWindowIcon,
  ShrinkIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { MermaidViewer, type MermaidViewerRef } from '@verdent/design';
import { t } from '@lingui/core/macro';
import { useService } from '@verdent/service-store-sdk';
import dayjs from 'dayjs';
import { reaction } from 'mobx';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { appController } from '../models/AppController';
import { ThemeStore } from '../models/theme/ThemeStore';
import { ipcService } from '../services/IPCService';
import { openFileIntent } from '../services/editor/openFileIntent';
import { STANDALONE_WORKSPACE_ID } from './FileEditor/workspace/standaloneEditorIds';
import { convertSvgToBase64, saveSvgAsPng } from '../utils/svgToPng';
import { ChatMessageContext } from './ChatMessage/context/ChatMessageContext';
import ErrorBoundary from './ErrorBoundary';

interface MermaidBlockProps {
  code: string;
  mode?: 'default' | 'inner';
}

export const MermaidBlock = React.memo(function MermaidBlock({
  code,
  mode = 'default',
}: MermaidBlockProps) {
  const blockRef = useRef<HTMLDivElement>(null);
  const mermaidRef = useRef<MermaidViewerRef>(null);
  const [hasError, setHasError] = useState(false);
  const themeStore = useService(ThemeStore);
  const [themeName, setThemeName] = useState(() => themeStore.currentThemeName());
  const isDark = themeName.includes('dark');
  const isFeedContent = React.useContext(ChatMessageContext) !== null;
  const [shouldRenderDiagram, setShouldRenderDiagram] = useState(!isFeedContent);

  const errorMessage = t`The chart failed to display and will be presented in code`;

  // Monitor theme changes
  useEffect(() => {
    const dispose = reaction(
      () => themeStore.currentThemeName(),
      newTheme => {
        setThemeName(newTheme);
      },
    );
    return dispose;
  }, [themeStore]);

  useEffect(() => {
    if (!isFeedContent) {
      setShouldRenderDiagram(true);
      return;
    }
    if (shouldRenderDiagram) return;

    const block = blockRef.current;
    if (!block || typeof IntersectionObserver === 'undefined') {
      setShouldRenderDiagram(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        setShouldRenderDiagram(true);
        observer.disconnect();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(block);
    return () => observer.disconnect();
  }, [isFeedContent, shouldRenderDiagram]);

  const handleZoomIn = useCallback(() => {
    mermaidRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    mermaidRef.current?.zoomOut();
  }, []);

  const handleDownload = useCallback(async () => {
    const svg = mermaidRef.current?.getSvg();
    if (!svg) return;

    const defaultFileName = `mermaid-${dayjs().format('YYYYMMDD-HHmmss')}.png`;
    const result = await ipcService.client.showSaveDialog({
      defaultPath: defaultFileName,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });

    if (result.canceled || !result.filePath) return;

    try {
      await saveSvgAsPng({
        svgString: svg,
        filePath: result.filePath,
        theme: isDark ? 'dark' : 'light',
      });
    } catch (error) {
      console.error('Failed to save mermaid image:', error);
    }
  }, [isDark]);

  const handlePreview = useCallback(async () => {
    const svg = mermaidRef.current?.getSvg();
    if (!svg) return;

    try {
      const theme = isDark ? 'dark' : 'light';
      const base64Data = await convertSvgToBase64({ svgString: svg, theme });
      const fileName = 'mermaid-preview.png';
      const filePath = await ipcService.file.saveBase64ToTemp(base64Data, fileName);

      const activeProject = appController.activeProject;
      const workspace = activeProject?.activeWorkspace;

      await openFileIntent({
        workspaceId: workspace?.id ?? STANDALONE_WORKSPACE_ID,
        projectId: activeProject?.id,
        projectSource: activeProject?.sourceKind,
        filePath,
        delegateSystemOpen: false,
        fileTreeVisible: isFeedContent ? false : undefined,
      });
    } catch (error) {
      console.error('Failed to preview mermaid image:', error);
    }
  }, [isDark, isFeedContent]);

  const handleCopyCode = useCallback(() => {
    navigator.clipboard.writeText(code);
  }, [code]);

  const bgClassName =
    mode === 'inner'
      ? 'bg-background-feed-AI-black-background-v2'
      : 'bg-background-feed-AI-background-v2';

  return (
    <div
      ref={blockRef}
      className={`w-full rounded-[12px] overflow-hidden border-[0.5px] border-border-clear-10-6-v2 ${bgClassName}`}
    >
      <div className='flex min-h-11 items-center justify-between px-3 py-2'>
        <span className='text-[14px] font-normal leading-5 text-black-clear-85-v2'>Mermaid</span>
        <div className='flex items-center gap-1'>
          {!hasError ? (
            <>
              <IconButton
                icon={<DownloadPlanWindowIcon size={14} />}
                size={24}
                tooltip={t`Download`}
                onPress={handleDownload}
                className='text-black-clear-45-v2'
              />
              <IconButton
                icon={<EnlargeIcon size={14} />}
                size={24}
                tooltip={t`Zoom In`}
                onPress={handleZoomIn}
                className='text-black-clear-45-v2'
              />
              <IconButton
                icon={<ShrinkIcon size={14} />}
                size={24}
                tooltip={t`Zoom Out`}
                onPress={handleZoomOut}
                className='text-black-clear-45-v2'
              />
              <IconButton
                icon={<ExpandLargeWindowIcon size={14} />}
                size={24}
                tooltip={t`Open in Editor`}
                onPress={handlePreview}
                className='text-black-clear-45-v2'
              />
            </>
          ) : (
            <IconButton
              icon={<CopyAIcon size={14} />}
              size={24}
              tooltip={t`Copy`}
              onPress={handleCopyCode}
              className='text-black-clear-45-v2'
            />
          )}
        </div>
      </div>
      <ErrorBoundary
        scope='mermaid-viewer'
        autoRetry
        maxRetryCount={2}
        fallback={
          <div className='p-3 overflow-auto' style={{ height: 263 }}>
            <pre className='text-xs text-black-clear-65-v2 whitespace-pre-wrap'>{code}</pre>
          </div>
        }
      >
        {shouldRenderDiagram ? (
          <MermaidViewer
            ref={mermaidRef}
            code={code}
            isDark={isDark}
            height={263}
            errorMessage={errorMessage}
            onError={() => setHasError(true)}
            onSuccess={() => setHasError(false)}
          />
        ) : (
          <div aria-hidden className='h-[263px] w-full' />
        )}
      </ErrorBoundary>
    </div>
  );
});
