import type { AnimatePresenceProps as FramerAnimatePresenceProps } from 'framer-motion';
import { AnimatePresence as FramerAnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';

import { useAnimationEnabled } from '../../contexts/AnimationContext';

export interface AnimatePresenceProps extends FramerAnimatePresenceProps {
  children: ReactNode;
}

export function AnimatePresence({ children, ...props }: AnimatePresenceProps) {
  const animationEnabled = useAnimationEnabled();

  if (!animationEnabled) {
    return <>{children}</>;
  }

  return <FramerAnimatePresence {...props}>{children}</FramerAnimatePresence>;
}
