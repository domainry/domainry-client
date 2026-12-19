import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { OnboardingPopoverCard } from './OnboardingPopoverCard';
import { OnboardingTourController } from './OnboardingTourController';
import type { OnboardingConfig } from './types';

export interface OnboardingTourOverlayProps {
  config: OnboardingConfig;
}

export const OnboardingTourOverlay = observer(({ config }: OnboardingTourOverlayProps) => {
  const controller = useMemo(() => new OnboardingTourController(config), [config]);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const portalContainerRef = useCallback((node: HTMLDivElement | null) => {
    setPortalContainer(node);
  }, []);

  useEffect(() => {
    void controller.start();
  }, [controller]);

  useEffect(() => {
    if (!controller.isOpen) return;

    const onReposition = debounce(() => controller.refreshAnchors(), 16);

    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);

    let rafId = 0;
    const stabilizeDeadline = Date.now() + 1500;
    const tick = () => {
      controller.refreshAnchors();
      if (Date.now() < stabilizeDeadline) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            onReposition();
          });

    if (resizeObserver) {
      resizeObserver.observe(document.body);
      const currentAnchor = controller.currentAnchorElement;
      if (currentAnchor instanceof Element) {
        resizeObserver.observe(currentAnchor);
      }
    }

    const mutationObserver =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            onReposition();
          });

    mutationObserver?.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      onReposition.cancel();
      cancelAnimationFrame(rafId);
    };
  }, [controller, controller.currentStepId, controller.isOpen]);

  if (
    !controller.ready ||
    !controller.isOpen ||
    !controller.currentStep ||
    !controller.currentAnchorRect
  ) {
    return null;
  }

  const rect = controller.currentAnchorRect;
  const placement = controller.currentPlacement;
  const gap = 8;

  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  let triggerTop = centerY;
  let triggerLeft = centerX;

  const dir = placement.split('-')[0];
  const align = placement.split('-')[1]; // 'start' | 'end' | undefined

  // For -start / -end alignments HeroUI aligns the popover edge to the trigger.
  // Place the 1px trigger on the anchor's corresponding edge so the popover
  // edge lines up with the anchor edge (matches Figma spec).
  if (dir === 'bottom' || dir === 'top') {
    triggerTop = dir === 'top' ? rect.top - gap : rect.top + rect.height + gap;
    if (align === 'start') {
      triggerLeft = rect.left;
    } else if (align === 'end') {
      triggerLeft = rect.left + rect.width;
    } else {
      triggerLeft = centerX;
    }
  } else if (dir === 'left' || dir === 'right') {
    triggerLeft = dir === 'left' ? rect.left - gap : rect.left + rect.width + gap;
    if (align === 'start') {
      triggerTop = rect.top;
    } else if (align === 'end') {
      triggerTop = rect.top + rect.height;
    } else {
      triggerTop = centerY;
    }
  }

  const stepOffset = controller.currentStep.offset;
  if (stepOffset) {
    triggerLeft += stepOffset.x ?? 0;
    triggerTop += stepOffset.y ?? 0;
  }

  const triggerStyle = {
    position: 'fixed' as const,
    left: `${triggerLeft}px`,
    top: `${triggerTop}px`,
    width: '1px',
    height: '1px',
    pointerEvents: 'none' as const,
  };

  const spotlightOpt = controller.currentStep.spotlight;
  const spotlightPadding = typeof spotlightOpt === 'object' ? (spotlightOpt.padding ?? 5) : 5;
  const spotlightRadius = typeof spotlightOpt === 'object' ? (spotlightOpt.borderRadius ?? 5) : 5;

  return createPortal(
    <div className='fixed inset-0 pointer-events-auto' style={{ zIndex: 200000 }}>
      <div
        style={{
          position: 'absolute',
          left: rect.left - spotlightPadding,
          top: rect.top - spotlightPadding,
          width: rect.width + spotlightPadding * 2,
          height: rect.height + spotlightPadding * 2,
          borderRadius: spotlightRadius,
          boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.30)',
          pointerEvents: 'none',
        }}
      />

      {/* Container for Popover portal — keeps its z-index: 100000 scoped inside z-40 */}
      <div ref={portalContainerRef} className='pointer-events-auto' />

      {portalContainer && (
        <Popover
          key={`${controller.currentStep.id}-${Math.round(triggerTop)}-${Math.round(triggerLeft)}`}
          isOpen
          placement={placement}
          disableAnimation
          portalContainer={portalContainer}
        >
          <PopoverTrigger>
            <div style={triggerStyle} />
          </PopoverTrigger>
          <PopoverContent className='p-0 border-none bg-transparent shadow-none'>
            <OnboardingPopoverCard controller={controller} stepId={controller.currentStep.id} />
          </PopoverContent>
        </Popover>
      )}
    </div>,
    document.body,
  );
});
