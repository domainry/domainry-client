export interface RectLike {
  top: number;
  bottom: number;
  width: number;
  height: number;
}

const DEFAULT_EDGE_PADDING = 24;

export function computeScrollDeltaForRect(
  scrollerRect: RectLike,
  targetRect: RectLike,
  edgePadding = DEFAULT_EDGE_PADDING,
): number {
  if (targetRect.height === 0) return 0;
  if (targetRect.top >= scrollerRect.top && targetRect.bottom <= scrollerRect.bottom) return 0;
  if (targetRect.top < scrollerRect.top) {
    return targetRect.top - scrollerRect.top - edgePadding;
  }
  if (targetRect.bottom > scrollerRect.bottom) {
    return targetRect.bottom - scrollerRect.bottom + edgePadding;
  }
  return 0;
}
