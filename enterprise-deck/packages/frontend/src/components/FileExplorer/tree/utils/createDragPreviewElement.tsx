import React from 'react';
import { createRoot } from 'react-dom/client';
import { FileIcon } from '../../../FileIcon';

type CreateDragPreviewParams = {
  fileName: string;
  isDirectory: boolean;
  count: number;
};

const GlobalDragPreview: React.FC<CreateDragPreviewParams> = ({ fileName, isDirectory, count }) => {
  return (
    <div className='flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-white/95 dark:bg-gray-800/95 backdrop-blur-sm border border-gray-300/50 dark:border-gray-600/50 shadow-lg select-none scale-95'>
      <FileIcon path={fileName} isDirectory={isDirectory} size={16} className='flex-shrink-0' />

      <span className='text-xs text-gray-700 dark:text-gray-200 font-medium whitespace-nowrap max-w-[180px] truncate'>
        {count > 1 ? `${count} 个项目` : fileName}
      </span>

      {count > 1 && (
        <div className='flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-blue-500 text-white text-[10px] font-semibold rounded-full flex-shrink-0'>
          {count}
        </div>
      )}
    </div>
  );
};

const DRAG_PREVIEW_OFFSET = 1;

export function createGlobalDragPreview(
  params: CreateDragPreviewParams,
  initialPosition: { x: number; y: number },
): { updatePosition: (pos: { x: number; y: number }) => void; dispose: () => void } {
  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    transform: `translate(${initialPosition.x + DRAG_PREVIEW_OFFSET}px, ${
      initialPosition.y + DRAG_PREVIEW_OFFSET
    }px)`,
    pointerEvents: 'none',
    zIndex: '9999',
  });

  document.body.appendChild(container);

  const root = createRoot(container);
  root.render(<GlobalDragPreview {...params} />);

  const updatePosition = ({ x, y }: { x: number; y: number }) => {
    container.style.transform = `translate(${x + DRAG_PREVIEW_OFFSET}px, ${
      y + DRAG_PREVIEW_OFFSET
    }px)`;
  };

  let isDisposed = false;
  const dispose = () => {
    if (isDisposed) return;
    isDisposed = true;

    // 使用 queueMicrotask 延迟卸载，避免在 React 渲染期间同步卸载
    queueMicrotask(() => {
      root.unmount();
      if (container.parentNode) {
        container.parentNode.removeChild(container);
      }
    });
  };

  return {
    updatePosition,
    dispose,
  };
}
