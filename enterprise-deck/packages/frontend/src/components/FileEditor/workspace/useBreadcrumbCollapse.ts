import { useCallback, useEffect, useRef, useState } from 'react';

import { BREADCRUMB_ELLIPSIS_TOKEN } from '../../../utils/breadcrumbUtils';

const SEPARATOR = '›';
const MIN_LEADING = 1;
const MIN_TRAILING = 1;

const buildBreadcrumbText = (segments: string[]): string => {
  return segments.join(` ${SEPARATOR} `);
};

const collapseWithLevel = (segments: readonly string[], collapseCount: number): string[] => {
  if (collapseCount <= 0 || segments.length <= 2) {
    return [...segments];
  }

  const maxCollapse = segments.length - MIN_LEADING - MIN_TRAILING;
  const actualCollapse = Math.min(collapseCount, maxCollapse);

  if (actualCollapse <= 0) {
    return [...segments];
  }

  const leading = segments.slice(0, MIN_LEADING);
  const trailing = segments.slice(segments.length - MIN_TRAILING);

  return [...leading, BREADCRUMB_ELLIPSIS_TOKEN, ...trailing];
};

const findOptimalCollapse = (
  segments: readonly string[],
  containerWidth: number,
  measureFn: (text: string) => number,
): string[] => {
  if (segments.length === 0) {
    return [];
  }

  const fullText = buildBreadcrumbText([...segments]);
  const fullWidth = measureFn(fullText);

  if (fullWidth <= containerWidth) {
    return [...segments];
  }

  const maxCollapse = segments.length - MIN_LEADING - MIN_TRAILING;
  if (maxCollapse <= 0) {
    return [...segments];
  }

  let left = 1;
  let right = maxCollapse;
  let result = collapseWithLevel(segments, maxCollapse);

  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    const collapsed = collapseWithLevel(segments, mid);
    const text = buildBreadcrumbText(collapsed);
    const width = measureFn(text);

    if (width <= containerWidth) {
      result = collapsed;
      right = mid - 1;
    } else {
      left = mid + 1;
    }
  }

  return result;
};

// 浅比较两个数组是否相等
const areArraysEqual = (a: string[], b: string[]): boolean => {
  if (a.length !== b.length) return false;
  return a.every((item, index) => item === b[index]);
};

export const useBreadcrumbCollapse = (
  segments: readonly string[],
  containerRef: React.RefObject<HTMLElement | null>,
): string[] => {
  // 惰性初始化，避免初始状态与后续计算不一致
  const [collapsedSegments, setCollapsedSegments] = useState<string[]>(() => [...segments]);
  const measureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fontStyleRef = useRef<string>('');

  const getMeasureContext = useCallback(() => {
    if (!measureCanvasRef.current) {
      measureCanvasRef.current = document.createElement('canvas');
    }
    const ctx = measureCanvasRef.current.getContext('2d');
    if (ctx && fontStyleRef.current) {
      ctx.font = fontStyleRef.current;
    }
    return ctx;
  }, []);

  const measureText = useCallback(
    (text: string): number => {
      const ctx = getMeasureContext();
      if (!ctx) return 0;
      return ctx.measureText(text).width;
    },
    [getMeasureContext],
  );

  const updateCollapse = useCallback(() => {
    const container = containerRef.current;
    if (!container || segments.length === 0) {
      const newSegments = [...segments];
      // 只有结果真正变化时才更新 state，避免触发无限循环
      setCollapsedSegments(prev => (areArraysEqual(prev, newSegments) ? prev : newSegments));
      return;
    }

    const computedStyle = getComputedStyle(container);
    fontStyleRef.current = `${computedStyle.fontSize} ${computedStyle.fontFamily}`;

    const ctx = getMeasureContext();
    if (ctx) {
      ctx.font = fontStyleRef.current;
    }

    const padding = parseFloat(computedStyle.paddingLeft) + parseFloat(computedStyle.paddingRight);
    const availableWidth = container.clientWidth - padding - 16;

    const optimal = findOptimalCollapse(segments, availableWidth, measureText);
    // 只有结果真正变化时才更新 state，避免触发无限循环
    setCollapsedSegments(prev => (areArraysEqual(prev, optimal) ? prev : optimal));
  }, [segments, containerRef, getMeasureContext, measureText]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const resizeObserver = new ResizeObserver(() => {
      updateCollapse();
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
    };
  }, [containerRef, updateCollapse]);

  return collapsedSegments;
};
