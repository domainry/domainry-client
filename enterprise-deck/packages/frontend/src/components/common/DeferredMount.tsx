import {
  Children,
  type CSSProperties,
  cloneElement,
  isValidElement,
  type ReactNode,
  useEffect,
  useState,
} from 'react';

type DeferredMountStrategy = 'frame' | 'idle';
type DeferredMountAnimationDirection = 'from-right' | 'from-left' | 'from-top' | 'from-bottom';

type DeferredMountAnimation = {
  direction?: DeferredMountAnimationDirection;
  durationMs?: number;
  easing?: string;
  distancePx?: number;
  fade?: boolean;
};

type DeferredMountProps = {
  children: ReactNode;
  deferKey: string;
  active?: boolean;
  strategy?: DeferredMountStrategy;
  delayMs?: number;
  idleTimeoutMs?: number;
  placeholder?: ReactNode;
  animation?: false | DeferredMountAnimation;
};

function scheduleFrame(callback: () => void, delayMs: number): () => void {
  let timeoutId: number | null = null;
  const frameId = window.requestAnimationFrame(() => {
    timeoutId = window.setTimeout(callback, delayMs);
  });

  return () => {
    window.cancelAnimationFrame(frameId);
    if (timeoutId != null) window.clearTimeout(timeoutId);
  };
}

function scheduleIdle(callback: () => void, delayMs: number, timeoutMs: number): () => void {
  let cancelIdle: (() => void) | null = null;
  const timeoutId = window.setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(callback, { timeout: timeoutMs });
      cancelIdle = () => window.cancelIdleCallback(handle);
      return;
    }
    cancelIdle = scheduleFrame(callback, 0);
  }, delayMs);

  return () => {
    window.clearTimeout(timeoutId);
    cancelIdle?.();
  };
}

function getEnterTransform(
  direction: DeferredMountAnimationDirection,
  distancePx: number,
): string {
  if (direction === 'from-left') return `translate3d(-${distancePx}px,0,0)`;
  if (direction === 'from-top') return `translate3d(0,-${distancePx}px,0)`;
  if (direction === 'from-bottom') return `translate3d(0,${distancePx}px,0)`;
  return `translate3d(${distancePx}px,0,0)`;
}

export function DeferredMount({
  children,
  deferKey,
  active = true,
  strategy = 'frame',
  delayMs = 0,
  idleTimeoutMs = 2000,
  placeholder = null,
  animation = false,
}: DeferredMountProps) {
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [entered, setEntered] = useState(false);
  const animationConfig = animation === false ? null : animation;
  const shouldAnimate = animationConfig != null;
  const ready = active && readyKey === deferKey;

  useEffect(() => {
    setReadyKey(null);
    setEntered(false);
    if (!active) return;

    const cancel =
      strategy === 'idle'
        ? scheduleIdle(() => setReadyKey(deferKey), delayMs, idleTimeoutMs)
        : scheduleFrame(() => setReadyKey(deferKey), delayMs);

    return cancel;
  }, [active, deferKey, delayMs, idleTimeoutMs, strategy]);

  useEffect(() => {
    if (!ready || !shouldAnimate) return;
    const frameId = window.requestAnimationFrame(() => {
      setEntered(true);
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [ready, shouldAnimate]);

  if (!ready) return placeholder;
  if (!animationConfig) return children;

  const {
    direction = 'from-bottom',
    durationMs = 180,
    easing = 'cubic-bezier(0.2, 0, 0, 1)',
    distancePx = 8,
    fade = true,
  } = animationConfig;
  const transitionProperties = ['transform', fade ? 'opacity' : null]
    .filter((property): property is string => property != null)
    .map(property => `${property} ${durationMs}ms ${easing}`)
    .join(', ');

  if (Children.count(children) !== 1) return children;
  const child = Children.only(children);
  if (!isValidElement<{ style?: CSSProperties }>(child)) return children;

  return cloneElement(child, {
    style: {
      ...child.props.style,
      opacity: fade ? (entered ? 1 : 0) : child.props.style?.opacity,
      transform: entered ? 'translate3d(0,0,0)' : getEnterTransform(direction, distancePx),
      transition: transitionProperties,
      willChange: 'transform, opacity',
    },
  });
}
