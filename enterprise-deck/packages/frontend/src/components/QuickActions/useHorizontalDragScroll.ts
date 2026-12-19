import { type MouseEvent, type PointerEvent, useRef, useState } from 'react';

const DRAG_THRESHOLD_PX = 4;

type DragState = {
  pointerId: number;
  startX: number;
  startScrollLeft: number;
  dragged: boolean;
};

export function useHorizontalDragScroll() {
  const dragStateRef = useRef<DragState | undefined>(undefined);
  const suppressClickRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const finishDrag = (event: PointerEvent<HTMLDivElement>, suppressClick: boolean) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    suppressClickRef.current = suppressClick && state.dragged;
    dragStateRef.current = undefined;
    setIsDragging(false);

    if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  return {
    isDragging,
    dragScrollProps: {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerType === 'touch' || (event.pointerType === 'mouse' && event.button !== 0)) {
          return;
        }
        dragStateRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startScrollLeft: event.currentTarget.scrollLeft,
          dragged: false,
        };
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const state = dragStateRef.current;
        if (!state || state.pointerId !== event.pointerId) return;

        const deltaX = event.clientX - state.startX;
        if (!state.dragged && Math.abs(deltaX) < DRAG_THRESHOLD_PX) return;
        if (!state.dragged) {
          state.dragged = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          setIsDragging(true);
        }
        event.preventDefault();
        event.currentTarget.scrollLeft = state.startScrollLeft - deltaX;
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        finishDrag(event, true);
      },
      onPointerCancel(event: PointerEvent<HTMLDivElement>) {
        finishDrag(event, false);
      },
      onClickCapture(event: MouseEvent<HTMLDivElement>) {
        if (!suppressClickRef.current) return;
        suppressClickRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
