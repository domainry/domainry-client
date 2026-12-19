import { Variants } from 'framer-motion';

export const motionVariants: Record<string, Variants> = {
  springScale: {
    initial: {
      scale: 0.8,
      opacity: 1,
    },
    enter: {
      scale: 1,
      opacity: 1,
      transition: {
        type: 'spring',
        bounce: 0,
        duration: 0.3,
      },
    },
    exit: {
      scale: 0.96,
      opacity: 0,
      transition: {
        type: 'spring',
        bounce: 0,
        duration: 0.3,
      },
    },
  },
};
