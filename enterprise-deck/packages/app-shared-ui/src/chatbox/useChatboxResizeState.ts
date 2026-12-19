import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

export function useChatboxResizeState(
  targetRef: RefObject<HTMLElement | null>,
  compactWidthThreshold: number,
): boolean {
  const [isCompactWidth, setIsCompactWidth] = useState(false);

  useEffect(() => {
    if (!targetRef.current) return;

    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        setIsCompactWidth(entry.contentRect.width < compactWidthThreshold);
      }
    });

    resizeObserver.observe(targetRef.current);
    return () => {
      resizeObserver.disconnect();
    };
  }, [targetRef, compactWidthThreshold]);

  return isCompactWidth;
}
