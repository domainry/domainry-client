import { cn } from '@verdent/design';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useDragToClose } from './useDragToClose';

const BASE_BOTTOM_SHEET_Z_INDEX = 1200;
let bottomSheetStackSequence = 0;

const CloseGlyph = () => (
  <svg viewBox='0 0 16 16' fill='none' aria-hidden className='size-4'>
    <path
      d='M4 4l8 8M12 4l-8 8'
      stroke='currentColor'
      strokeWidth='1.5'
      strokeLinecap='round'
    />
  </svg>
);

// ---------------------------------------------------------------------------
// BottomSheet — mobile-first 底部抽屉
//   - 受控：isOpen 控制开关，onClose 触发关闭
//   - 内置：遮罩、向上滑入、scroll-lock、Esc 关闭、向下拖动关闭
//   - 内容滚动：sheet 内部独立滚动，下拉只在 handle / title 区触发关闭
//
// 设计点：
//   1. 不锁定具体业务，content 由调用方注入（模型选择、附件菜单、引用操作…）
//   2. maxHeight 限制最大高度（默认 85vh），始终保留上方一段背景以便点关
//   3. 顶部 grab handle 同时是视觉锚 + 拖拽热区
// ---------------------------------------------------------------------------

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  content: ReactNode;
  /** 最大高度，默认 85vh。 */
  maxHeight?: string;
  sheetClassName?: string;
  backdropClassName?: string;
  showHandle?: boolean;
  showCloseButton?: boolean;
}

export function BottomSheet({
  isOpen,
  onClose,
  title,
  content,
  maxHeight = '85vh',
  sheetClassName,
  backdropClassName,
  showHandle = false,
  showCloseButton = true,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [stackZIndex, setStackZIndex] = useState(BASE_BOTTOM_SHEET_Z_INDEX);
  const { dragOffset, handlers } = useDragToClose(onClose);

  useEffect(() => {
    if (!isOpen) return;
    bottomSheetStackSequence += 1;
    setStackZIndex(BASE_BOTTOM_SHEET_Z_INDEX + bottomSheetStackSequence);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const sheet = (
    <div
      className={cn(
        'fixed inset-0',
        !isOpen && 'pointer-events-none',
      )}
      style={{ zIndex: stackZIndex }}
      aria-hidden={!isOpen}
      role='presentation'
    >
      <div
        onClick={onClose}
        className={cn(
          'absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200',
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
          backdropClassName,
        )}
      />
      <div
        ref={sheetRef}
        role='dialog'
        aria-modal='true'
        style={{
          maxHeight,
          transform: isOpen ? `translateY(${dragOffset}px)` : 'translateY(100%)',
          transition:
            dragOffset > 0 ? 'none' : 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
        className={cn(
          'absolute inset-x-0 bottom-0 flex flex-col',
          'rounded-t-[16px] bg-background-deck-overlay-modal-v2',
          isOpen && 'shadow-[0_-12px_40px_rgba(0,0,0,0.25)]',
          sheetClassName,
        )}
      >
        <div {...handlers} className='flex-none touch-none select-none'>
          {showHandle && (
            <div className='flex justify-center pt-2'>
              <div className='h-1 w-9 rounded-full bg-black-clear-15-v2' />
            </div>
          )}
          {(title || showCloseButton) && (
            <div className='relative flex items-center justify-center px-4 pt-4 pb-2'>
              <div className='min-w-0 truncate text-center text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                {title}
              </div>
              {showCloseButton && (
                <button
                  type='button'
                  aria-label='Close'
                  onClick={onClose}
                  onPointerDown={e => e.stopPropagation()}
                  className='absolute right-4 top-1/2 flex h-6 w-6 flex-none -translate-y-1/2 items-center justify-center rounded text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
                >
                  <CloseGlyph />
                </button>
              )}
            </div>
          )}
        </div>
        <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>{content}</div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(sheet, document.body);
}
