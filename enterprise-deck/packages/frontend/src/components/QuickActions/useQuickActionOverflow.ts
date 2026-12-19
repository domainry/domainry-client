import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const QUICK_ACTION_GAP = 12;
const MAX_ROWS = 2;

function countRows(widths: number[], availableWidth: number) {
  let rows = 1;
  let rowWidth = 0;

  for (const width of widths) {
    if (rowWidth > 0 && rowWidth + QUICK_ACTION_GAP + width > availableWidth) {
      rows += 1;
      rowWidth = width;
    } else {
      rowWidth += (rowWidth > 0 ? QUICK_ACTION_GAP : 0) + width;
    }
  }

  return rows;
}

export function useQuickActionOverflow(actionSignature: string, actionCount: number) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measurementRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(actionCount);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const measurement = measurementRef.current;
    if (!container || !measurement || container.clientWidth === 0) return;

    const actionWidths = Array.from(
      measurement.querySelectorAll<HTMLElement>('[data-quick-action-measure]'),
      element => element.getBoundingClientRect().width,
    );
    const moreButton = measurement.querySelector<HTMLElement>('[data-more-measure]');
    if (actionWidths.length !== actionCount || !moreButton) return;

    const availableWidth = Math.min(container.clientWidth, 800);
    if (countRows(actionWidths, availableWidth) <= MAX_ROWS) {
      setVisibleCount(actionCount);
      return;
    }

    const moreWidth = moreButton.getBoundingClientRect().width;
    let nextVisibleCount = 0;
    for (let count = actionCount - 1; count >= 0; count -= 1) {
      if (countRows([...actionWidths.slice(0, count), moreWidth], availableWidth) <= MAX_ROWS) {
        nextVisibleCount = count;
        break;
      }
    }
    setVisibleCount(nextVisibleCount);
  }, [actionCount]);

  useLayoutEffect(() => {
    setVisibleCount(actionCount);
    measure();

    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [actionCount, actionSignature, measure]);

  return { containerRef, measurementRef, visibleCount };
}
