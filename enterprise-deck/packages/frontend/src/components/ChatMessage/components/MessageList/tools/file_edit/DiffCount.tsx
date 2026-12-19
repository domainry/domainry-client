import { keyframes } from '@emotion/react';
import styled from '@emotion/styled';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';

import { useAnimationEnabled } from '@/contexts/AnimationContext';

export interface DiffResult {
  insertions: number;
  deletions: number;
  isNew?: boolean;
  isDelete?: boolean;
}

interface DiffCountProps {
  animate?: boolean;
  diff: DiffResult | undefined;
}

const MIN_COUNT_DURATION_MS = 160;
const MAX_COUNT_DURATION_MS = 720;
const DURATION_PER_CHANGE_MS = 4;

function useAnimatedDiffValue(target: number, animate: boolean): number {
  const initialValue = animate ? Math.min(target, 1) : target;
  const [displayValue, setDisplayValue] = useState(initialValue);
  const displayValueRef = useRef(initialValue);

  useEffect(() => {
    let frameId: number | undefined;

    const updateDisplayValue = (nextValue: number) => {
      displayValueRef.current = nextValue;
      setDisplayValue(nextValue);
    };

    if (!animate || target <= displayValueRef.current) {
      updateDisplayValue(target);
      return;
    }

    const startValue = displayValueRef.current;
    const change = target - startValue;
    const duration = Math.min(
      MAX_COUNT_DURATION_MS,
      Math.max(MIN_COUNT_DURATION_MS, change * DURATION_PER_CHANGE_MS),
    );
    let startTime: number | undefined;

    const tick = (timestamp: number) => {
      startTime ??= timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      const nextValue =
        progress === 1
          ? target
          : Math.min(target, Math.floor(startValue + change * easedProgress));

      if (nextValue !== displayValueRef.current) {
        updateDisplayValue(nextValue);
      }

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [animate, target]);

  return displayValue;
}

function DiffValue({
  animate,
  className,
  prefix,
  value,
}: {
  animate: boolean;
  className: string;
  prefix: '+' | '-';
  value: number;
}) {
  const displayValue = useAnimatedDiffValue(value, animate);

  return (
    <span className={className} aria-label={`${prefix}${value}`}>
      <AnimatedValue $animate={animate} aria-hidden>
        {prefix}
        {displayValue}
      </AnimatedValue>
    </span>
  );
}

export const DiffCount: React.FC<DiffCountProps> = observer(({ animate = false, diff }) => {
  const animationEnabled = useAnimationEnabled();

  if (!diff) return null;
  if (diff.insertions === 0 && diff.deletions === 0) return null;

  const shouldAnimate = animate && animationEnabled;

  return (
    <Container>
      {diff.isNew && (
        <DiffValue
          animate={shouldAnimate}
          className='diff-add'
          prefix='+'
          value={diff.insertions}
        />
      )}
      {!diff.isNew && diff.insertions > 0 && (
        <DiffValue
          animate={shouldAnimate}
          className='diff-add'
          prefix='+'
          value={diff.insertions}
        />
      )}
      {!diff.isNew && diff.deletions > 0 && (
        <DiffValue
          animate={shouldAnimate}
          className='diff-remove'
          prefix='-'
          value={diff.deletions}
        />
      )}
    </Container>
  );
});

const numberChange = keyframes`
  from {
    opacity: 0.2;
    transform: translateY(35%);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const AnimatedValue = styled.span<{ $animate: boolean }>`
  display: inline-block;
  animation: ${({ $animate }) => ($animate ? numberChange : 'none')} 180ms
    cubic-bezier(0.2, 0.8, 0.2, 1);
  will-change: ${({ $animate }) => ($animate ? 'transform, opacity' : 'auto')};

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    will-change: auto;
  }
`;

export const Container = styled.span`
  flex: none;
  padding: 0 4px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 500;
  font-family: 'JetBrains Mono', 'SF Mono', 'Menlo', 'Monaco', 'Courier New', monospace;

  .diff-add {
    color: rgb(16, 185, 129);

    @media (prefers-color-scheme: dark) {
      color: rgb(52, 211, 153);
    }
  }

  .diff-remove {
    color: rgb(239, 68, 68);

    @media (prefers-color-scheme: dark) {
      color: rgb(248, 113, 113);
    }
  }
`;
