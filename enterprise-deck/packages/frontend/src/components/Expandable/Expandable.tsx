import type { ReactNode } from 'react';

import { AnimatePresence } from 'framer-motion';

import { Motion } from '../Motion';

interface ExpandableProps {
  isExpanded: boolean;
  children: ReactNode;
  className?: string;
  duration?: number;
  animateOnMount?: boolean;
}

export function Expandable({
  isExpanded,
  children,
  className,
  duration = 0.3,
  animateOnMount = true,
}: ExpandableProps) {
  return (
    <AnimatePresence initial={animateOnMount}>
      {isExpanded && (
        <Motion
          className={className}
          initial={{ height: 0 }}
          animate={{ height: 'auto' }}
          exit={{ height: 0 }}
          transition={{
            height: { duration, ease: 'easeInOut' },
          }}
          style={{ overflow: 'hidden' }}
        >
          {children}
        </Motion>
      )}
    </AnimatePresence>
  );
}
