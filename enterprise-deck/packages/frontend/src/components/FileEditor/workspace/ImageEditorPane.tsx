/**
 * ImageEditorPane - react-konva based image viewer
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  EnlargeIcon,
  HandGrabIcon,
  LassoSelectIcon,
  SendIcon,
  ShrinkIcon,
} from '@verdent/design/icons';
import { Button, IconButton, Tooltip } from '@verdent/design/v2';
import { useService } from '@verdent/service-store-sdk';
import Konva from 'konva';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image as KonvaImage, Layer, Rect, Stage } from 'react-konva';
import { toastController } from '@/components/Toast';
import { ThemeStore } from '../../../models/theme';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { ImageEditorInput } from '../../../services/editor/ImageEditorInput';
import { ipcService } from '../../../services/IPCService';
import { isAbsolutePath, joinPathSegments } from '../../../utils/filePath';
import { formatShortcut } from '../../../utils/formatShortcut';
import { useAddToChat } from '../../AddToChat';
import { getChangesEditorPage, logEditorPanelClick } from '../../MonacoDiffViewer/logEditorPanel';
import { FileBreadcrumb } from './FileBreadcrumb';

export interface ImageEditorPaneProps {
  input: ImageEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

interface DrawingRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ANNOTATION_STROKE = '#089f7b';
const ANNOTATION_FILL = 'rgba(8,159,123,0.15)';
const ANNOTATION_CORNER_RADIUS = 8;
const MIN_SCALE = 0.05;
const MAX_SCALE = 10;
const BUTTON_SCALE_BY = 1.25;
const MAX_WHEEL_DELTA = 40;
const WHEEL_ZOOM_SPEED = 0.004;

function getWheelZoomFactor(event: WheelEvent): number {
  const delta =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? event.deltaY * 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? event.deltaY * 100
        : event.deltaY;
  const limitedDelta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, delta));
  return Math.exp(-limitedDelta * WHEEL_ZOOM_SPEED);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, button, [contenteditable="true"]'));
}

function getFittedImageViewport(
  image: HTMLImageElement,
  stageSize: { width: number; height: number },
) {
  const padding = 40;
  const scale = Math.min(
    (stageSize.width - padding) / image.naturalWidth,
    (stageSize.height - padding) / image.naturalHeight,
    1,
  );
  return {
    scale,
    position: {
      x: (stageSize.width - image.naturalWidth * scale) / 2,
      y: (stageSize.height - image.naturalHeight * scale) / 2,
    },
  };
}

export const ImageEditorPane: React.FC<ImageEditorPaneProps> = observer(({ input }) => {
  useLingui();

  const initialCachedImage = input.cachedImageResource;
  const [imageUrl, setImageUrl] = useState<string | null>(initialCachedImage?.value.url ?? null);
  const [htmlImage, setHtmlImage] = useState<HTMLImageElement | null>(
    initialCachedImage?.value.image ?? null,
  );
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [scale, setScale] = useState<number>(1.0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [loading, setLoading] = useState(!initialCachedImage);
  const [error, setError] = useState<string | null>(null);
  const [isAnnotateMode, setIsAnnotateMode] = useState(true);
  const [isPanMode, setIsPanMode] = useState(false);
  const [isSpacePanActive, setIsSpacePanActive] = useState(false);

  // Annotation state
  const [drawingRect, setDrawingRect] = useState<DrawingRect | null>(null);
  const [pendingRect, setPendingRect] = useState<DrawingRect | null>(null);
  const [pendingComment, setPendingComment] = useState('');
  const isDrawing = useRef(false);
  const pendingInputRef = useRef<HTMLTextAreaElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const stageRef = useRef<Konva.Stage>(null);

  const addToChatService = useAddToChat();

  const telemetryPage = useMemo(() => getChangesEditorPage(input) ?? 'code', [input]);

  const fullImagePath = useMemo(() => {
    if (isAbsolutePath(input.filePath)) return input.filePath;
    if (input.workingDir) return joinPathSegments(input.workingDir, input.filePath);
    return input.filePath;
  }, [input.filePath, input.workingDir]);
  const imageCacheRevision = input.imageCacheRevision;

  const themeStore = useService(ThemeStore);
  const isDarkMode = themeStore.useStore(() => themeStore.isDarkMode());

  // ── Resize observer ──
  const [containerNode, setContainerNode] = useState<HTMLDivElement | null>(null);
  const containerCallbackRef = useCallback((node: HTMLDivElement | null) => {
    setContainerNode(node);
  }, []);

  useEffect(() => {
    if (!containerNode) return;
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) {
        setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(containerNode);
    return () => observer.disconnect();
  }, [containerNode]);

  // ── Load image ──
  useEffect(() => {
    let disposed = false;

    const loadImage = async () => {
      try {
        if (!fullImagePath) {
          setError(t`No active workspace`);
          setLoading(false);
          return;
        }

        const cachedImage = input.cachedImageResource;
        if (cachedImage?.fullPath === fullImagePath) {
          setHtmlImage(cachedImage.value.image);
          setImageUrl(cachedImage.value.url);
          setError(null);
          setLoading(false);
          return;
        }

        setLoading(true);
        setError(null);
        const resource = await input.loadImageResource(fullImagePath);
        if (disposed || !resource) return;
        setHtmlImage(resource.value.image);
        setImageUrl(resource.value.url);
        setLoading(false);
      } catch (err) {
        console.error('Failed to load image:', err);
        if (!disposed) {
          const message = err instanceof Error ? err.message : t`Failed to load image file`;
          setError(message);
          toastController.error({ title: 'Image Error', description: message });
          setLoading(false);
        }
      }
    };

    void loadImage();
    return () => {
      disposed = true;
    };
  }, [fullImagePath, imageCacheRevision, input]);

  // ── Fit image on load / resize ──
  useEffect(() => {
    if (!htmlImage || !stageSize.width || !stageSize.height) return;
    const viewport = getFittedImageViewport(htmlImage, stageSize);
    setScale(viewport.scale);
    setPosition(viewport.position);
  }, [htmlImage, stageSize.width, stageSize.height]);

  // ── Zoom ──
  const handleZoomIn = useCallback(() => {
    logEditorPanelClick({ page: telemetryPage, target: 'design_zoom_in' });
    const newScale = Math.min(scale * BUTTON_SCALE_BY, MAX_SCALE);
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    const anchor = { x: (cx - position.x) / scale, y: (cy - position.y) / scale };
    setScale(newScale);
    setPosition({ x: cx - anchor.x * newScale, y: cy - anchor.y * newScale });
  }, [scale, position, stageSize, telemetryPage]);

  const handleZoomOut = useCallback(() => {
    logEditorPanelClick({ page: telemetryPage, target: 'design_zoom_out' });
    const newScale = Math.max(scale / BUTTON_SCALE_BY, MIN_SCALE);
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    const anchor = { x: (cx - position.x) / scale, y: (cy - position.y) / scale };
    setScale(newScale);
    setPosition({ x: cx - anchor.x * newScale, y: cy - anchor.y * newScale });
  }, [scale, position, stageSize, telemetryPage]);

  // ── Wheel zoom (centered on pointer) ──
  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const pointer = stageRef.current?.getPointerPosition();
      if (!pointer) return;
      const newScale = Math.max(
        MIN_SCALE,
        Math.min(scale * getWheelZoomFactor(e.evt), MAX_SCALE),
      );
      if (newScale === scale) return;
      const anchor = {
        x: (pointer.x - position.x) / scale,
        y: (pointer.y - position.y) / scale,
      };
      setScale(newScale);
      setPosition({
        x: pointer.x - anchor.x * newScale,
        y: pointer.y - anchor.y * newScale,
      });
    },
    [scale, position],
  );

  // ── Pan drag ──
  const handleDragEnd = useCallback((e: Konva.KonvaEventObject<DragEvent>) => {
    if (e.target === stageRef.current) {
      setPosition({ x: e.target.x(), y: e.target.y() });
    }
  }, []);

  // ── Annotation: coordinate helper ──
  const screenToCanvas = useCallback((): { x: number; y: number } | null => {
    const pointer = stageRef.current?.getPointerPosition();
    if (!pointer) return null;
    return {
      x: (pointer.x - position.x) / scale,
      y: (pointer.y - position.y) / scale,
    };
  }, [position, scale]);

  // ── Annotation: clamp point to image bounds ──
  const clampToImage = useCallback(
    (pt: { x: number; y: number }): { x: number; y: number } => {
      if (!htmlImage) return pt;
      return {
        x: Math.max(0, Math.min(pt.x, htmlImage.naturalWidth)),
        y: Math.max(0, Math.min(pt.y, htmlImage.naturalHeight)),
      };
    },
    [htmlImage],
  );

  const isInsideImage = useCallback(
    (pt: { x: number; y: number }): boolean => {
      if (!htmlImage) return false;
      return (
        pt.x >= 0 && pt.x <= htmlImage.naturalWidth && pt.y >= 0 && pt.y <= htmlImage.naturalHeight
      );
    },
    [htmlImage],
  );

  // ── Annotation: mouse handlers ──
  const isPanActive = isPanMode || isSpacePanActive;

  const handleMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!isAnnotateMode || isPanActive || pendingRect) return;

      const pos = screenToCanvas();
      if (!pos || !isInsideImage(pos)) return;

      isDrawing.current = true;
      setDrawingRect({ x: pos.x, y: pos.y, width: 0, height: 0 });
    },
    [isAnnotateMode, isPanActive, pendingRect, screenToCanvas, isInsideImage],
  );

  const handleMouseMove = useCallback(() => {
    if (!isDrawing.current || !drawingRect) return;
    const pos = screenToCanvas();
    if (!pos) return;
    const clamped = clampToImage(pos);
    setDrawingRect(prev =>
      prev ? { ...prev, width: clamped.x - prev.x, height: clamped.y - prev.y } : prev,
    );
  }, [drawingRect, screenToCanvas, clampToImage]);

  const handleMouseUp = useCallback(() => {
    if (!isDrawing.current || !drawingRect) return;
    isDrawing.current = false;

    // Normalize negative width/height
    const x = drawingRect.width < 0 ? drawingRect.x + drawingRect.width : drawingRect.x;
    const y = drawingRect.height < 0 ? drawingRect.y + drawingRect.height : drawingRect.y;
    const w = Math.abs(drawingRect.width);
    const h = Math.abs(drawingRect.height);

    if (w > 5 && h > 5) {
      setPendingRect({ x, y, width: w, height: h });
      setPendingComment('');
      setTimeout(() => pendingInputRef.current?.focus(), 50);
    }
    setDrawingRect(null);
  }, [drawingRect]);

  // ── Annotation: generate mask image ──
  const generateMaskImage = useCallback((rect: DrawingRect, img: HTMLImageElement): string => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;

    // Draw the original image as the base
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Fill the selected region with white
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(
      Math.round(rect.x),
      Math.round(rect.y),
      Math.round(rect.width),
      Math.round(rect.height),
    );

    // Return base64 without data URL prefix
    return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
  }, []);

  // ── Annotation: confirm / cancel ──
  const handleConfirmAnnotation = useCallback(() => {
    if (!pendingRect || !htmlImage || !pendingComment.trim()) return;

    logEditorPanelClick({ page: telemetryPage, target: 'design_send_chat' });

    // Generate and save mask image, then insert text to chat
    const comment = pendingComment.trim();
    const imagePath = fullImagePath;
    const maskBase64 = generateMaskImage(pendingRect, htmlImage);
    const maskFileName = `annotation-mask-${Date.now()}.png`;
    ipcService.file
      .saveBase64ToTemp(maskBase64, maskFileName)
      .then((savedPath: string) => {
        const inserted = addToChatService.insertImageAnnotation({
          imagePath,
          maskPath: savedPath,
          comment,
          imagePreviewUrl: imageUrl ?? undefined,
          maskPreviewUrl: `data:image/png;base64,${maskBase64}`,
        });
        if (!inserted) {
          toastController.error({
            title: t`Annotation Error`,
            description: t`Failed to add annotation to chat`,
          });
          return;
        }
        setPendingRect(null);
        setPendingComment('');
      })
      .catch((err: unknown) => {
        console.error('[ImageAnnotation] Failed to save mask:', err);
        toastController.error({
          title: t`Annotation Error`,
          description: err instanceof Error ? err.message : t`Failed to save annotation mask`,
        });
      });
  }, [
    pendingRect,
    pendingComment,
    htmlImage,
    fullImagePath,
    imageUrl,
    addToChatService,
    generateMaskImage,
    telemetryPage,
  ]);

  const handleCancelAnnotation = useCallback(() => {
    setPendingRect(null);
    setPendingComment('');
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        if (event.repeat || isEditableTarget(event.target)) return;
        event.preventDefault();
        setIsSpacePanActive(true);
        return;
      }
      if (event.key === 'Escape' && pendingRect) {
        event.preventDefault();
        event.stopPropagation();
        handleCancelAnnotation();
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setIsSpacePanActive(false);
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (
        pendingRect &&
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        handleCancelAnnotation();
      }
    };
    const handleWindowBlur = () => setIsSpacePanActive(false);

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [pendingRect, handleCancelAnnotation]);

  // ── Popover position ──
  const pendingPopoverStyle = useMemo((): React.CSSProperties | null => {
    if (!pendingRect) return null;
    const screenX = pendingRect.x * scale + position.x;
    const screenY = (pendingRect.y + pendingRect.height) * scale + position.y;
    return { position: 'absolute', left: screenX, top: screenY + 8, zIndex: 10 };
  }, [pendingRect, scale, position]);

  const breadcrumbPath = useMemo(() => input.filePath, [input.filePath]);

  // ── Content ──
  let content: React.ReactNode;

  if (loading) {
    content = (
      <div className='flex flex-1 flex-col items-center justify-center text-default-400'>
        <div className='text-sm font-medium mb-2'>
          <Trans>Loading image…</Trans>
        </div>
        <div className='text-xs'>
          <Trans>Wait while we load your image</Trans>
        </div>
      </div>
    );
  } else if (error) {
    content = (
      <div className='flex flex-1 flex-col items-center justify-center text-danger'>
        <div className='text-sm font-medium mb-2'>
          <Trans>Failed to load image</Trans>
        </div>
        <div className='text-xs mb-4'>{error}</div>
        <button
          type='button'
          className='px-3 py-1 text-xs rounded bg-default-900 text-default-0'
          onClick={() => {
            setLoading(true);
            setError(null);
            setImageUrl(null);
            setHtmlImage(null);
          }}
        >
          <Trans>Retry</Trans>
        </button>
      </div>
    );
  } else if (!htmlImage) {
    content = (
      <div className='flex flex-1 items-center justify-center text-default-500'>
        <div className='text-xs'>
          <Trans>Image not available</Trans>
        </div>
      </div>
    );
  } else {
    const handleToggleAnnotate = () => {
      logEditorPanelClick({ page: telemetryPage, target: 'design_select' });
      setIsAnnotateMode(prev => {
        const next = !prev;
        if (next) setIsPanMode(false);
        return next;
      });
    };

    const handleTogglePan = () => {
      logEditorPanelClick({ page: telemetryPage, target: 'design_zoom_grab' });
      setIsPanMode(prev => {
        const next = !prev;
        if (next) setIsAnnotateMode(false);
        return next;
      });
    };

    content = (
      <>
        {/* Canvas */}
        <div
          ref={containerCallbackRef}
          className='flex-1 overflow-hidden relative bg-transparent'
          style={{ cursor: isPanActive ? 'grab' : isAnnotateMode ? 'crosshair' : 'default' }}
        >
          <Stage
            ref={stageRef}
            width={stageSize.width}
            height={stageSize.height}
            scaleX={scale}
            scaleY={scale}
            x={position.x}
            y={position.y}
            draggable={isPanActive && !pendingRect}
            onWheel={handleWheel}
            onDragEnd={handleDragEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            <Layer>
              <KonvaImage image={htmlImage} x={0} y={0} />
            </Layer>

            <Layer>
              {/* Drawing preview (while dragging) */}
              {drawingRect && (
                <Rect
                  x={drawingRect.x}
                  y={drawingRect.y}
                  width={drawingRect.width}
                  height={drawingRect.height}
                  stroke={ANNOTATION_STROKE}
                  strokeWidth={1}
                  fill={ANNOTATION_FILL}
                  cornerRadius={ANNOTATION_CORNER_RADIUS / scale}
                  strokeScaleEnabled={false}
                />
              )}

              {/* Pending rect (waiting for confirm) */}
              {pendingRect && (
                <Rect
                  x={pendingRect.x}
                  y={pendingRect.y}
                  width={pendingRect.width}
                  height={pendingRect.height}
                  stroke={ANNOTATION_STROKE}
                  strokeWidth={1}
                  fill={ANNOTATION_FILL}
                  cornerRadius={ANNOTATION_CORNER_RADIUS / scale}
                  strokeScaleEnabled={false}
                />
              )}
            </Layer>
          </Stage>

          {/* Input popover */}
          {pendingRect && pendingPopoverStyle && (
            <div
              ref={popoverRef}
              style={pendingPopoverStyle}
              className='flex w-[320px] flex-col gap-2 rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-2 shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'
            >
              <textarea
                ref={pendingInputRef}
                value={pendingComment}
                onChange={e => setPendingComment(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmAnnotation();
                  }
                  e.stopPropagation();
                }}
                placeholder={t`Describe what you'd like to change…`}
                className='w-full min-h-[20px] max-h-[194px] resize-none bg-transparent text-[13px] leading-5 text-foreground placeholder-foreground-400 outline-none'
                rows={1}
              />
              <div className='flex items-center justify-end'>
                <button
                  type='button'
                  className={`flex items-center justify-center size-6 rounded cursor-pointer transition-colors ${
                    pendingComment.trim()
                      ? 'text-foreground-500 hover:text-foreground'
                      : 'text-foreground-300 cursor-not-allowed'
                  }`}
                  disabled={!pendingComment.trim()}
                  onClick={handleConfirmAnnotation}
                >
                  <SendIcon size={20} />
                </button>
              </div>
            </div>
          )}

          {/* Floating toolbar — center-lower of the editor */}
          <div className='absolute bottom-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-[6px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>
            <button
              type='button'
              className={`flex h-8 items-center justify-center gap-[4px] rounded-[8px] px-[10px] py-[5px] text-[14px] font-normal leading-[22px] text-black-clear-65-v2 transition-colors ${
                isAnnotateMode
                  ? 'bg-status-success-success-transparent-v2'
                  : 'bg-background-deck-leftbutton-v2 hover:bg-background-deck-leftbutton-v2'
              }`}
              onClick={handleToggleAnnotate}
            >
              <LassoSelectIcon size={16} className='shrink-0' />
              <span>
                <Trans>Select</Trans>
              </span>
            </button>
            <IconButton
              icon={<EnlargeIcon />}
              size={28}
              tooltip={t`Zoom in`}
              placement='top'
              className='text-black-clear-65-v2'
              onPress={handleZoomIn}
            />
            <IconButton
              icon={<ShrinkIcon />}
              size={28}
              tooltip={t`Zoom out`}
              placement='top'
              className='text-black-clear-65-v2'
              onPress={handleZoomOut}
            />
            <Tooltip
              content={
                <span className='flex items-center gap-1.5'>
                  <span>{t`Pan`}</span>
                  <span className='text-black-clear-35-v2'>{formatShortcut('space')}</span>
                </span>
              }
              placement='top'
              closeDelay={0}
            >
              <IconButton
                icon={<HandGrabIcon />}
                size={28}
                aria-label={`${t`Pan`} ${formatShortcut('space')}`}
                className={
                  isPanMode
                    ? '!bg-[rgba(12,186,140,0.2)] !text-[#0cba8c] data-[hover=true]:!bg-[rgba(12,186,140,0.28)] data-[hover=true]:!text-[#0cba8c]'
                    : 'text-black-clear-65-v2'
                }
                onPress={handleTogglePan}
              />
            </Tooltip>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className='flex flex-col h-full w-full overflow-hidden bg-transparent'>
      <FileBreadcrumb filePath={breadcrumbPath} />
      <div className='flex-1 overflow-hidden flex flex-col'>{content}</div>
    </div>
  );
});
