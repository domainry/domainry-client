import React, { createContext, useContext } from 'react';

export type MessageHighlightStyle = 'route' | 'reply' | 'search';

export type MessageHighlightSurface =
  | { type: 'turn'; messageId: number }
  | { type: 'user-bubble'; messageId: number }
  | { type: 'assistant-block'; messageId: number; assistantMessageId: string }
  | { type: 'task-card'; messageId: number };

export interface MessageHighlightRequest {
  surface: MessageHighlightSurface;
  style?: MessageHighlightStyle;
  durationMs?: number;
}

export interface ActiveMessageHighlightTarget extends MessageHighlightRequest {
  key: number;
  index: number;
}

export interface MessageHighlightActivationRequest extends MessageHighlightRequest {
  key: number;
  index: number;
}

interface HighlightableSurfaceProps {
  surface: MessageHighlightSurface | null | undefined;
  asChild?: boolean;
  className?: string;
  children:
    | React.ReactNode
    | ((className: string | undefined) => React.ReactNode);
}

export const MessageHighlightContext = createContext<ActiveMessageHighlightTarget | null>(null);

export function useMessageHighlightTarget(): ActiveMessageHighlightTarget | null {
  return useContext(MessageHighlightContext);
}

export function getMessageHighlightClassName(
  target: ActiveMessageHighlightTarget | null | undefined,
  surface: MessageHighlightSurface,
): string | undefined {
  if (!target || !surfacesMatch(target.surface, surface)) return undefined;

  if (surface.type === 'turn') {
    return target.style === 'search'
      ? 'bg-black-clear-6-v2 transition-colors duration-200 rounded-[8px]'
      : 'message-highlight-animation rounded-[8px]';
  }

  if (surface.type === 'assistant-block') {
    return 'before:border-black-clear-2-v2 before:bg-black-clear-2-v2 before:transition-colors';
  }

  return '!shadow-[0_0_0_8px_var(--color-black-clear-2-v2)] transition-[box-shadow,background-color,border-color] duration-200 rounded-[8px]';
}

export function useMessageHighlightClassName(
  surface: MessageHighlightSurface | null | undefined,
): string | undefined {
  const target = useMessageHighlightTarget();
  return surface ? getMessageHighlightClassName(target, surface) : undefined;
}

export function useActiveMessageHighlight(
  request: MessageHighlightActivationRequest | undefined,
): ActiveMessageHighlightTarget | null {
  const [activeTarget, setActiveTarget] = React.useState<ActiveMessageHighlightTarget | null>(null);
  const animationFrameRef = React.useRef<number | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (!request) return;

    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    setActiveTarget(null);
    animationFrameRef.current = window.requestAnimationFrame(() => {
      animationFrameRef.current = null;
      setActiveTarget(request);
      timerRef.current = setTimeout(() => {
        setActiveTarget(current =>
          current?.key === request.key && current.index === request.index ? null : current,
        );
        timerRef.current = null;
      }, request.durationMs ?? 2200);
    });
  }, [request]);

  React.useEffect(() => {
    return () => {
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
      }
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return activeTarget;
}

export function HighlightableSurface({
  surface,
  asChild = false,
  className,
  children,
}: HighlightableSurfaceProps): React.ReactNode {
  const highlightClassName = useMessageHighlightClassName(surface);
  const mergedClassName = mergeClassNames(className, highlightClassName);

  if (typeof children === 'function') {
    return children(mergedClassName);
  }

  if (asChild) {
    const child = React.Children.only(children);
    if (!React.isValidElement<{ className?: string }>(child)) return child;
    return React.cloneElement(child, {
      className: mergeClassNames(child.props.className, mergedClassName),
    });
  }

  return React.createElement('div', { className: mergedClassName }, children);
}

function surfacesMatch(active: MessageHighlightSurface, candidate: MessageHighlightSurface): boolean {
  if (active.type !== candidate.type) return false;
  if (active.messageId !== candidate.messageId) return false;
  if (active.type === 'assistant-block' && candidate.type === 'assistant-block') {
    return active.assistantMessageId === candidate.assistantMessageId;
  }
  return true;
}

function mergeClassNames(
  ...classNames: Array<string | undefined | null | false>
): string | undefined {
  const merged = classNames.filter(Boolean).join(' ');
  return merged || undefined;
}
