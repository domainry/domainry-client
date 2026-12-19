import { useRef, useState, useEffect, useCallback } from 'react';
import { OverlayScrollbarsComponentRef } from 'overlayscrollbars-react';

interface UseScrollAnchorOptions {
  threshold?: number;
}

interface UseScrollAnchorReturn<T extends string> {
  activeId: T;
  scrollContainerRef: React.RefObject<OverlayScrollbarsComponentRef | null>;
  registerAnchor: (id: T) => React.RefObject<HTMLDivElement | null>;
  scrollTo: (id: T) => void;
}

export function useScrollAnchor<T extends string>(
  defaultId: T,
  options: UseScrollAnchorOptions = {},
): UseScrollAnchorReturn<T> {
  const { threshold = 50 } = options;

  const [activeId, setActiveId] = useState<T>(defaultId);
  const activeIdRef = useRef<T>(defaultId);
  const scrollContainerRef = useRef<OverlayScrollbarsComponentRef>(null);
  const anchorsRef = useRef<Map<T, React.RefObject<HTMLDivElement | null>>>(new Map());
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  activeIdRef.current = activeId;

  const registerAnchor = useCallback((id: T) => {
    if (!anchorsRef.current.has(id)) {
      anchorsRef.current.set(id, { current: null });
    }
    return anchorsRef.current.get(id)!;
  }, []);

  const scrollTo = useCallback((id: T) => {
    setActiveId(id);

    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    isProgrammaticScrollRef.current = true;

    const targetRef = anchorsRef.current.get(id);
    const target = targetRef?.current;
    if (!target) {
      isProgrammaticScrollRef.current = false;
      return;
    }

    const viewport = scrollContainerRef.current?.osInstance()?.elements().viewport;
    if (viewport) {
      viewport.scrollTo({ top: target.offsetTop, behavior: 'smooth' });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 500);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let viewport: HTMLElement | null = null;
    let retryCount = 0;
    const maxRetries = 10;

    const handleScroll = () => {
      if (!viewport || isProgrammaticScrollRef.current) return;

      const scrollTop = viewport.scrollTop;
      const anchors = Array.from(anchorsRef.current.entries());

      const sorted = anchors
        .map(([id, ref]) => ({ id, top: ref.current?.offsetTop ?? 0 }))
        .sort((a, b) => a.top - b.top);

      let currentId = sorted[0]?.id;
      for (const { id, top } of sorted) {
        if (scrollTop + threshold >= top) {
          currentId = id;
        } else {
          break;
        }
      }

      if (currentId && currentId !== activeIdRef.current) {
        setActiveId(currentId);
      }
    };

    const tryAttachListener = () => {
      const osInstance = scrollContainerRef.current?.osInstance();
      if (osInstance) {
        viewport = osInstance.elements().viewport;
        if (viewport) {
          viewport.addEventListener('scroll', handleScroll);
          return true;
        }
      }
      return false;
    };

    if (!tryAttachListener()) {
      const intervalId = setInterval(() => {
        retryCount++;
        if (tryAttachListener() || retryCount >= maxRetries) {
          clearInterval(intervalId);
        }
      }, 100);

      return () => {
        clearInterval(intervalId);
        viewport?.removeEventListener('scroll', handleScroll);
      };
    }

    return () => {
      viewport?.removeEventListener('scroll', handleScroll);
    };
  }, [threshold]);

  return { activeId, scrollContainerRef, registerAnchor, scrollTo };
}
