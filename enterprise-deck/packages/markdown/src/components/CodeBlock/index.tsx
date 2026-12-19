import { Ctx } from '@milkdown/ctx';
import { useLingui } from '@lingui/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import styles from './index.module.less';
import { codeBlockCommCtx } from '@/plugins/code-block/ctx';
import iconTuozhuai from '@assets/icons/icon-tuozhuai.svg';
import {
  CopyAIcon,
  DownloadPlanWindowIcon,
  EnlargeIcon,
  ExpandLargeWindowIcon,
  ShrinkIcon,
} from '@verdent/design/icons';
import { IconButton, Switch, MermaidViewer } from '@verdent/design/v2';
import type { MermaidViewerRef } from '@verdent/design/v2';

interface CodeBlockProps {
  // 代码块语言标识
  language: string;
  // 代码内容
  content: string;
  // milkdown中的全局变量，ctx
  ctx: Ctx;
  // 编辑器容器挂载回调
  onEditorMount?: (container: HTMLDivElement) => void;
}

const CodeBlock: React.FC<CodeBlockProps> = ({
  language = 'text',
  content,
  ctx,
  onEditorMount,
}) => {
  const { i18n } = useLingui();
  const isMermaid = language === 'mermaid';
  const [isShowEditor, setIsShowEditor] = useState(false);
  const [hasMermaidError, setHasMermaidError] = useState(false);
  const mermaidViewerRef = useRef<MermaidViewerRef>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const normalEditorRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [editorWidth, setEditorWidth] = useState<number | null>(null);
  const isDragging = useRef(false);

  const handleMermaidError = useCallback((error: Error) => {
    console.error('Mermaid render error:', error);
    setHasMermaidError(true);
  }, []);

  const handleMermaidSuccess = useCallback((svg: string) => {
    console.log('Mermaid render success, svg length:', svg.length);
    setHasMermaidError(false);
  }, []);

  const handleMouseDown = useCallback(() => {
    isDragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging.current || !bodyRef.current) return;
    const rect = bodyRef.current.getBoundingClientRect();
    const newWidth = e.clientX - rect.left;
    const minWidth = rect.width * 0.3;
    const maxWidth = rect.width * 0.7;
    setEditorWidth(Math.min(Math.max(newWidth, minWidth), maxWidth));
  }, []);

  const handleMouseUp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    if (mermaidViewerRef.current) {
      mermaidViewerRef.current.resetZoom();
    }
  }, []);

  const handleZoomIn = useCallback(() => {
    mermaidViewerRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    mermaidViewerRef.current?.zoomOut();
  }, []);

  const handleCopy = useCallback(() => {
    if (!content) return;
    navigator.clipboard.writeText(content);
  }, [content]);

  const onMermaidDownload = () => {
    const svg = mermaidViewerRef.current?.getSvg();
    if (svg) {
      const commState = ctx.get(codeBlockCommCtx.key);
      commState.onMermaidDownload?.(svg);
    }
  };

  const onMermaidPreview = () => {
    const svg = mermaidViewerRef.current?.getSvg();
    if (svg) {
      const commState = ctx.get(codeBlockCommCtx.key);
      commState.onMermaidPreview?.(svg);
    }
  };

  useEffect(() => {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  useEffect(() => {
    if (!isMermaid) return;

    if (isShowEditor && editorRef.current && onEditorMount) {
      onEditorMount(editorRef.current);
    }

    if (mermaidViewerRef.current) {
      setTimeout(() => {
        mermaidViewerRef.current?.resetZoom();
      }, 0);
    }
  }, [isShowEditor, isMermaid, onEditorMount]);

  useEffect(() => {
    if (isMermaid) return;
    if (normalEditorRef.current && onEditorMount) {
      onEditorMount(normalEditorRef.current);
    }
  }, [isMermaid, onEditorMount]);

  return (
    <div className={`${styles.container} ${isMermaid ? styles['mermaid-mode'] : ''}`}>
      <div className={styles.header}>
        <span className={styles.language}>{isMermaid ? 'Mermaid' : language}</span>
        <div className={styles['right-btns']}>
          {isMermaid && (
            <>
              <Switch
                size='xs'
                checked={isShowEditor}
                onValueChange={val => setIsShowEditor(val)}
              />
              <span className={styles['switch-label']}>{i18n._('Diagram code')}</span>
              <div className={styles.divider}></div>
            </>
          )}
          {content && (
            <IconButton
              icon={<CopyAIcon />}
              size={24}
              tooltip={i18n._('Copy')}
              className={styles['icon-button']}
              onPress={handleCopy}
            />
          )}
          {isMermaid && !hasMermaidError && (
            <>
              <IconButton
                icon={<DownloadPlanWindowIcon />}
                size={24}
                tooltip={i18n._('Download')}
                className={styles['icon-button']}
                onPress={onMermaidDownload}
              />
              <div className={styles.divider}></div>
              <IconButton
                icon={<EnlargeIcon />}
                size={24}
                tooltip={i18n._('Zoom In')}
                className={styles['icon-button']}
                onPress={handleZoomIn}
              />
              <IconButton
                icon={<ShrinkIcon />}
                size={24}
                tooltip={i18n._('Zoom Out')}
                className={styles['icon-button']}
                onPress={handleZoomOut}
              />
              <div className={styles.divider}></div>
              <IconButton
                icon={<ExpandLargeWindowIcon />}
                size={24}
                tooltip={i18n._('Open in Editor')}
                className={styles['icon-button']}
                onPress={onMermaidPreview}
              />
            </>
          )}
        </div>
      </div>
      {isMermaid ? (
        <div className={styles.body} ref={bodyRef}>
          {isShowEditor && (
            <>
              <div
                className={styles.editor}
                style={editorWidth !== null ? { width: `${editorWidth}px` } : undefined}
                ref={editorRef}
              />
              <div className={styles.resizer} onMouseDown={handleMouseDown}>
                <img src={iconTuozhuai} alt='drag' draggable={false} />
              </div>
            </>
          )}
          <MermaidViewer
            ref={mermaidViewerRef}
            code={content}
            isDark={ctx.get(codeBlockCommCtx.key).isDark}
            className={styles.mermaid}
            height={263}
            onError={handleMermaidError}
            onSuccess={handleMermaidSuccess}
            errorMessage={i18n._('Failed to render diagram')}
          />
        </div>
      ) : (
        <div className={styles.body}>
          <div className={styles.editor} ref={normalEditorRef} />
        </div>
      )}
    </div>
  );
};

export default CodeBlock;
