import type { ComponentPropsWithoutRef, CSSProperties, MutableRefObject, ReactNode } from 'react';
import { createContext, useContext, useRef, useState } from 'react';

import { useAnimationEnabled } from '@/contexts/AnimationContext';

const STREAMING_SEGMENT_INTERVAL_MS = 24;
const STREAMING_SEGMENT_MAX_DELAY_MS = 800;
const STREAMING_SEGMENT_FADE_DURATION_MS = 150;
const STREAMING_SEGMENT_CLASS_NAME = 'streaming-segment';
const STREAMING_SEGMENT_SKIP_TAGS = new Set([
  'annotation',
  'code',
  'math',
  'pre',
  'script',
  'style',
]);

export interface StreamingHastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: StreamingHastNode[];
}

interface StreamingSegmentTimeline {
  nextStartAtMs: number;
  nextOrderedRevealStartAtMs: number;
}

interface StreamingSegmentStyle extends CSSProperties {
  '--streaming-segment-delay'?: string;
}

interface IntlWordSegment {
  segment: string;
  isWordLike: boolean;
}

interface IntlWordSegmenter {
  segment(value: string): Iterable<IntlWordSegment>;
}

interface IntlWithSegmenter {
  Segmenter?: new (
    locale?: string | string[],
    options?: { granularity: 'word' },
  ) => IntlWordSegmenter;
}

const StreamingSegmentTimelineContext =
  createContext<MutableRefObject<StreamingSegmentTimeline> | null>(null);

function mergeSegmentBoundary(segments: string[], value: string, isWordLike: boolean): void {
  if (isWordLike || segments.length === 0) {
    segments.push(value);
    return;
  }
  segments[segments.length - 1] += value;
}

/**
 * Mirrors Codex's word-level streaming cadence: words (including CJK words) are
 * animated as stable units while whitespace and punctuation stay attached to
 * the preceding word.
 */
export function segmentStreamingText(value: string): string[] {
  if (!value) return [];

  const Segmenter = (Intl as IntlWithSegmenter).Segmenter;
  if (Segmenter) {
    const segments: string[] = [];
    const segmenter = new Segmenter(undefined, { granularity: 'word' });
    for (const part of segmenter.segment(value)) {
      mergeSegmentBoundary(segments, part.segment, part.isWordLike);
    }
    return segments;
  }

  const fallback = value.match(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_]/gu) ?? [value];
  const segments: string[] = [];
  for (const part of fallback) {
    mergeSegmentBoundary(segments, part, /[\p{L}\p{N}_]/u.test(part));
  }
  return segments;
}

export function rehypeStreamingSegments() {
  return (tree: StreamingHastNode) => {
    const visit = (node: StreamingHastNode): void => {
      if (!node.children || STREAMING_SEGMENT_SKIP_TAGS.has(node.tagName ?? '')) return;

      const nextChildren: StreamingHastNode[] = [];
      for (const child of node.children) {
        if (child.type !== 'text' || typeof child.value !== 'string') {
          if (child.type === 'element' && child.tagName === 'code') {
            nextChildren.push({
              type: 'element',
              tagName: 'span',
              properties: { className: [STREAMING_SEGMENT_CLASS_NAME] },
              children: [child],
            });
            continue;
          }

          visit(child);
          nextChildren.push(child);
          continue;
        }

        const segments = segmentStreamingText(child.value);
        if (segments.length === 0 || (segments.length === 1 && !segments[0].trim())) {
          nextChildren.push(child);
          continue;
        }

        for (const segment of segments) {
          nextChildren.push({
            type: 'element',
            tagName: 'span',
            properties: { className: [STREAMING_SEGMENT_CLASS_NAME] },
            children: [{ type: 'text', value: segment }],
          });
        }
      }
      node.children = nextChildren;
    };

    visit(tree);
  };
}

function reserveStreamingSegmentDelay(
  timeline: StreamingSegmentTimeline,
  preserveOrder = false,
  maxDelayMs = STREAMING_SEGMENT_MAX_DELAY_MS,
): number {
  const now = performance.now();
  const scheduledStartAt = Math.max(now, timeline.nextStartAtMs);
  const pendingDelayMs = Math.max(0, scheduledStartAt - now);
  const cappedStartAt = now + Math.min(maxDelayMs, pendingDelayMs);
  const revealStartAt = preserveOrder
    ? Math.max(cappedStartAt, timeline.nextOrderedRevealStartAtMs)
    : cappedStartAt;
  const delayMs = Math.max(0, revealStartAt - now);
  const nextStartAtMs =
    pendingDelayMs > STREAMING_SEGMENT_MAX_DELAY_MS
      ? now + STREAMING_SEGMENT_MAX_DELAY_MS
      : scheduledStartAt + STREAMING_SEGMENT_INTERVAL_MS;
  timeline.nextStartAtMs = preserveOrder
    ? Math.max(nextStartAtMs, revealStartAt + STREAMING_SEGMENT_INTERVAL_MS)
    : nextStartAtMs;
  if (preserveOrder) {
    timeline.nextOrderedRevealStartAtMs = revealStartAt + STREAMING_SEGMENT_INTERVAL_MS;
  }
  return delayMs;
}

export function StreamingSegmentTimelineProvider({ children }: { children: ReactNode }) {
  const parentTimelineRef = useContext(StreamingSegmentTimelineContext);
  const timelineRef = useRef<StreamingSegmentTimeline>({
    nextStartAtMs: 0,
    nextOrderedRevealStartAtMs: 0,
  });
  if (parentTimelineRef) {
    return <>{children}</>;
  }
  return (
    <StreamingSegmentTimelineContext.Provider value={timelineRef}>
      {children}
    </StreamingSegmentTimelineContext.Provider>
  );
}

export function useStreamingSegmentPendingDelayMs(): number {
  const animationEnabled = useAnimationEnabled();
  const timelineRef = useContext(StreamingSegmentTimelineContext);
  if (!animationEnabled || !timelineRef) return 0;

  const timeline = timelineRef.current;
  const finalRevealAtMs = Math.max(
    timeline.nextStartAtMs,
    timeline.nextOrderedRevealStartAtMs,
  );
  if (finalRevealAtMs <= 0) return 0;
  return Math.max(
    0,
    finalRevealAtMs + STREAMING_SEGMENT_FADE_DURATION_MS - performance.now(),
  );
}

export interface StreamingTimelineRevealProps extends ComponentPropsWithoutRef<'div'> {
  enabled?: boolean;
  preserveOrder?: boolean;
  animateLayout?: boolean;
  maxDelayMs?: number;
}

export function StreamingTimelineReveal({
  enabled = true,
  preserveOrder = false,
  animateLayout = false,
  maxDelayMs = STREAMING_SEGMENT_MAX_DELAY_MS,
  className,
  style,
  children,
  ...props
}: StreamingTimelineRevealProps) {
  const animationEnabled = useAnimationEnabled();
  const timelineRef = useContext(StreamingSegmentTimelineContext);
  const shouldAnimate = enabled && animationEnabled && timelineRef !== null;
  const [delayMs] = useState(() =>
    shouldAnimate && timelineRef
      ? reserveStreamingSegmentDelay(timelineRef.current, preserveOrder, maxDelayMs)
      : 0,
  );
  const revealStyle: StreamingSegmentStyle = {
    ...style,
    ...(shouldAnimate && { '--streaming-segment-delay': `${delayMs}ms` }),
  };

  return (
    <div
      className={
        shouldAnimate
          ? `${className ?? ''} streaming-segment-fade${
              animateLayout ? ' streaming-layout-reveal' : ''
            }`.trim()
          : className
      }
      style={revealStyle}
      {...props}
    >
      {animateLayout ? <div className='streaming-layout-reveal-content'>{children}</div> : children}
    </div>
  );
}

export type StreamingSegmentSpanProps = ComponentPropsWithoutRef<'span'> & {
  node?: StreamingHastNode;
};

export function StreamingPlainText({
  value,
  enabled = true,
}: {
  value: string;
  enabled?: boolean;
}) {
  if (!enabled) return <>{value}</>;
  const segments = segmentStreamingText(value);
  let startOffset = 0;

  return (
    <>
      {segments.map(segment => {
        const segmentStart = startOffset;
        startOffset += segment.length;
        return (
          <StreamingSegmentSpan
            // The source offset keeps already-painted words mounted as the target grows.
            key={segmentStart}
            className={STREAMING_SEGMENT_CLASS_NAME}
          >
            {segment}
          </StreamingSegmentSpan>
        );
      })}
    </>
  );
}

export function StreamingSegmentSpan({
  node: _node,
  className,
  style,
  ...props
}: StreamingSegmentSpanProps) {
  const animationEnabled = useAnimationEnabled();
  const timelineRef = useContext(StreamingSegmentTimelineContext);
  const isStreamingSegment = className?.split(/\s+/).includes(STREAMING_SEGMENT_CLASS_NAME);
  const [delayMs] = useState(() =>
    isStreamingSegment && timelineRef ? reserveStreamingSegmentDelay(timelineRef.current) : 0,
  );

  if (!isStreamingSegment || !animationEnabled) {
    return <span className={className} style={style} {...props} />;
  }

  const segmentStyle: StreamingSegmentStyle = {
    ...style,
    '--streaming-segment-delay': `${delayMs}ms`,
  };
  return <span className={`${className} streaming-segment-fade`} style={segmentStyle} {...props} />;
}
