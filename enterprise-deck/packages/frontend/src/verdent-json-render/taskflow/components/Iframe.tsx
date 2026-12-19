import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentRenderProps } from '../../react';

import type { IframeProps } from '../catalog';

import { ipcService } from '../../../services/IPCService';
import { useFontColorStyle } from './shared';

function isSrcdoc(src: string): boolean {
  const trimmed = src.trimStart();
  return trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype');
}

function isLocalFilePath(src: string): boolean {
  return src.startsWith('/') || src.startsWith('file://');
}

function toPreviewUrl(src: string): string {
  const filePath = src.startsWith('file://') ? src.slice(7) : src;
  return `verdent-preview://${filePath}`;
}

const MIN_HEIGHT = 120;

const DEVICE_PRESETS = {
  mobile: { width: 375, height: 667 },
  tablet: { width: 768, height: 1024 },
} as const;

export function Iframe({ element }: ComponentRenderProps<IframeProps>) {
  const {
    src,
    height: initialHeight = 400,
    title = 'Preview',
    device,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { src: '' };
  const fontColorStyle = useFontColorStyle();
  const protocolReady = useRef(false);
  const [ready, setReady] = useState(false);
  const [currentHeight, setCurrentHeight] = useState(
    device ? (DEVICE_PRESETS[device]?.height ?? initialHeight) : initialHeight,
  );
  const [isDragging, setIsDragging] = useState(false);
  const startY = useRef(0);
  const startHeight = useRef(0);

  const srcdoc = src ? isSrcdoc(src) : false;
  const localFile = src ? !srcdoc && isLocalFilePath(src) : false;

  useEffect(() => {
    if (!localFile || protocolReady.current) {
      setReady(true);
      return;
    }
    ipcService.taskflowRender.ensurePreviewProtocol().then(() => {
      protocolReady.current = true;
      setReady(true);
    });
  }, [localFile]);

  const onMouseMove = useCallback((e: MouseEvent) => {
    const delta = e.clientY - startY.current;
    setCurrentHeight(Math.max(MIN_HEIGHT, startHeight.current + delta));
  }, []);

  const onMouseUp = useCallback(() => {
    setIsDragging(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, [isDragging, onMouseMove, onMouseUp]);

  const onHandleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      startY.current = e.clientY;
      startHeight.current = currentHeight;
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [currentHeight],
  );

  if (!src || (localFile && !ready)) return null;

  const resolvedSrc = localFile ? toPreviewUrl(src) : src;
  const preset = device ? DEVICE_PRESETS[device] : null;

  const iframeEl = (
    <iframe
      {...(srcdoc ? { srcDoc: src } : { src: resolvedSrc })}
      sandbox='allow-scripts'
      title={title}
      className='border-0'
      style={{
        width: preset ? preset.width : '100%',
        height: currentHeight,
        pointerEvents: isDragging ? 'none' : 'auto',
      }}
    />
  );

  const resizeHandle = (
    <div
      onMouseDown={onHandleMouseDown}
      className='h-[6px] cursor-row-resize flex items-center justify-center bg-transparent hover:bg-black-clear-4-v2 transition-colors'
      style={{ width: preset ? preset.width : '100%' }}
    >
      <div className='w-8 h-[2px] rounded-full bg-black-clear-15-v2' />
    </div>
  );

  if (preset) {
    return (
      <div
        className={`flex flex-col items-center ${customClassName ?? ''}`}
        style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
      >
        <div className='text-[11px] text-black-clear-45-v2 mb-1'>
          {device === 'mobile' ? '📱' : '📱'} {preset.width} × {currentHeight}
        </div>
        <div
          className='overflow-hidden rounded-[24px] border-[3px] border-black-clear-15-v2 bg-white'
          style={{ width: preset.width + 6 }}
        >
          {iframeEl}
          {resizeHandle}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {iframeEl}
      {resizeHandle}
    </div>
  );
}
