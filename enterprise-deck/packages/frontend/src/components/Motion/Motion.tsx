import type { HTMLMotionProps } from 'framer-motion';
import { motion } from 'framer-motion';
import { ComponentPropsWithoutRef, forwardRef, ReactNode } from 'react';

import { useAnimationEnabled } from '../../contexts/AnimationContext';

export type MotionProps = HTMLMotionProps<'div'>;

export const Motion = forwardRef<HTMLDivElement, MotionProps>((props, ref) => {
  const animationEnabled = useAnimationEnabled();

  if (!animationEnabled) {
    const {
      initial: _initial,
      animate: _animate,
      exit: _exit,
      variants: _variants,
      transition: _transition,
      whileHover: _whileHover,
      whileTap: _whileTap,
      layout: _layout,
      custom: _custom,
      values: _values,
      onAnimationStart: _onAnimationStart,
      onAnimationComplete: _onAnimationComplete,
      onUpdate: _onUpdate,
      onDragStart: _onDragStart,
      onDragEnd: _onDragEnd,
      onDrag: _onDrag,
      onDirectionLock: _onDirectionLock,
      onDragTransitionEnd: _onDragTransitionEnd,
      drag: _drag,
      dragConstraints: _dragConstraints,
      dragElastic: _dragElastic,
      dragMomentum: _dragMomentum,
      dragPropagation: _dragPropagation,
      dragSnapToOrigin: _dragSnapToOrigin,
      dragTransition: _dragTransition,
      layoutId: _layoutId,
      layoutDependency: _layoutDependency,
      onLayoutAnimationStart: _onLayoutAnimationStart,
      onLayoutAnimationComplete: _onLayoutAnimationComplete,
      onViewportEnter: _onViewportEnter,
      onViewportLeave: _onViewportLeave,
      viewport: _viewport,
      whileDrag: _whileDrag,
      whileFocus: _whileFocus,
      whileInView: _whileInView,
      style,
      children,
      ...rest
    } = props;

    const cleanStyle = style as ComponentPropsWithoutRef<'div'>['style'];
    const cleanChildren = children as ReactNode;

    return (
      <div ref={ref} {...rest} style={cleanStyle}>
        {cleanChildren}
      </div>
    );
  }

  return <motion.div ref={ref} {...props} />;
});

Motion.displayName = 'Motion';
