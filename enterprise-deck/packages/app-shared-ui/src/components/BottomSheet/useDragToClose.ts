import { useRef, useState } from 'react';

// ---------------------------------------------------------------------------
// useDragToClose — 向下拖拽关闭的 pointer 钩子
//   仅处理纵向下滑：达到位移阈值或速度阈值即触发 onClose
//   抬手时若未触发则回弹（dragOffset 归零）
// ---------------------------------------------------------------------------

const DRAG_CLOSE_THRESHOLD_PX = 120;
const DRAG_CLOSE_VELOCITY = 0.5; // px / ms

export function useDragToClose(onClose: () => void) {
  const dragRef = useRef<{ startY: number; startAt: number } | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startAt: performance.now() };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const delta = e.clientY - dragRef.current.startY;
    setDragOffset(delta > 0 ? delta : 0);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const elapsed = performance.now() - dragRef.current.startAt;
    const delta = e.clientY - dragRef.current.startY;
    const velocity = delta / Math.max(elapsed, 1);
    dragRef.current = null;
    if (delta > DRAG_CLOSE_THRESHOLD_PX || velocity > DRAG_CLOSE_VELOCITY) {
      onClose();
    }
    setDragOffset(0);
  };

  return {
    dragOffset,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
  };
}
