import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { AheadIcon, BackIcon, ClosureIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';

import { useTheme } from '@/components/ThemeContext';

import type { OnboardingTourController } from './OnboardingTourController';

export interface OnboardingPopoverCardProps {
  controller: OnboardingTourController;
  stepId: string;
}

export const OnboardingPopoverCard = observer(
  ({ controller, stepId }: OnboardingPopoverCardProps) => {
    useLingui();
    const { theme } = useTheme();
    const step = controller.getStepById(stepId);
    if (!step) {
      console.warn(`[Onboarding] step not found: ${stepId}`);
      return <></>;
    }

    const stepIndex = controller.currentStepIndex;
    const total = controller.totalSteps;
    const isLast = controller.isLastStep;
    const isSingle = total === 1;
    const singleImage = step.imageSrcDark
      ? theme === 'light' && step.imageSrcLight
        ? step.imageSrcLight
        : step.imageSrcDark
      : null;

    // Compute arrow horizontal offset so it points at the anchor center, no
    // matter which -start / -end alignment HeroUI picked. CARD_W must stay in
    // sync with the `w-[180px]` class on the wrapper div below.
    const CARD_W = 180;
    const rect = controller.currentAnchorRect;
    const placement = controller.currentPlacement;
    const arrowDir = placement.split('-')[0];
    const arrowAlign = placement.split('-')[1];

    let arrowStyle: React.CSSProperties | null = null;
    if (rect && (arrowDir === 'bottom' || arrowDir === 'top')) {
      const anchorCenterX = rect.left + rect.width / 2;
      let popoverLeft: number;
      if (arrowAlign === 'end') popoverLeft = rect.left + rect.width - CARD_W;
      else if (arrowAlign === 'start') popoverLeft = rect.left;
      else popoverLeft = anchorCenterX - CARD_W / 2;
      const arrowOffset = anchorCenterX - popoverLeft;
      arrowStyle =
        arrowDir === 'bottom'
          ? {
              left: arrowOffset - 6,
              top: -6,
              width: 12,
              height: 6,
              clipPath: 'path("M0 6 L4 2 Q6 0 8 2 L12 6 Z")',
            }
          : {
              left: arrowOffset - 6,
              bottom: -6,
              width: 12,
              height: 6,
              clipPath: 'path("M0 0 L4 4 Q6 6 8 4 L12 0 Z")',
            };
    }

    return (
      <div className='relative w-[180px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2'>
        {arrowStyle ? (
          <div
            className='absolute bg-background-deck-overlay-modal-v2 pointer-events-none'
            style={arrowStyle}
          />
        ) : null}
        <button
          className='group absolute top-[3px] right-[3px] z-10 flex size-[22px] items-center justify-center rounded-full bg-white-clear-45-v2 ring-[0.5px] ring-black-clear-10-v2 ring-inset backdrop-blur-[8px] transition-colors hover:bg-white-clear-55-v2'
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          onClick={controller.finish}
        >
          <ClosureIcon className='size-[14px] text-black-clear-65-v2 transition-colors group-hover:text-black-clear-85-v2' />
        </button>
        {singleImage ? (
          <div className='mx-[6px] mt-[6px]'>
            <img
              src={singleImage}
              alt=''
              className='h-[100px] w-[168px] rounded-[4px] overflow-hidden object-cover'
            />
          </div>
        ) : null}

        <div className='px-[10px] pt-[10px] pb-[6px]'>
          <h3 className='text-[12px] leading-[18px] font-semibold text-black-clear-85-v2'>
            {step.title}
          </h3>
          {step.description ? (
            <p className='mt-[2px] text-[11px] leading-[16px] text-black-clear-65-v2'>
              {step.description}
            </p>
          ) : null}
        </div>

        <div className='flex items-center justify-between px-[10px] pb-[10px]'>
          {isSingle ? (
            <>
              <div />
              <button
                className='flex h-[20px] min-w-[40px] items-center justify-center rounded-[6px] bg-status-success-success-v2 px-[6px] text-[12px] leading-[18px] text-white transition-colors hover:bg-status-success-success-hover-v2 active:bg-status-success-success-active-v2'
                onClick={controller.finish}
              >
                {t`Got it`}
              </button>
            </>
          ) : (
            <>
              <div className='font-mono text-[11px] leading-[16px] text-black-clear-25-v2'>
                {`${stepIndex + 1}/${total}`}
              </div>
              <div className='flex items-center gap-[6px]'>
                <button
                  className={`flex size-[20px] items-center justify-center rounded-[6px] bg-black-clear-6-v2 text-black-clear-85-v2 transition-colors hover:bg-black-clear-10-v2 hover:text-black-clear-100-v2 active:bg-black-clear-15-v2 active:text-black-clear-100-v2 disabled:hover:bg-black-clear-6-v2 disabled:hover:text-black-clear-85-v2 ${!controller.canPrev ? 'opacity-40' : ''}`}
                  disabled={!controller.canPrev}
                  onClick={controller.prev}
                >
                  <BackIcon className='size-[12px]' />
                </button>
                {isLast ? (
                  <button
                    className='flex h-[20px] min-w-[40px] items-center justify-center rounded-[6px] bg-status-success-success-v2 px-[6px] text-[12px] leading-[18px] text-white transition-colors hover:bg-status-success-success-hover-v2 active:bg-status-success-success-active-v2'
                    onClick={controller.finish}
                  >
                    {t`Got it`}
                  </button>
                ) : (
                  <button
                    className={`flex size-[20px] items-center justify-center rounded-[6px] bg-status-success-success-v2 text-white transition-colors hover:bg-status-success-success-hover-v2 active:bg-status-success-success-active-v2 disabled:hover:bg-status-success-success-v2 ${!controller.canNext ? 'cursor-not-allowed opacity-40' : ''}`}
                    disabled={!controller.canNext}
                    onClick={controller.next}
                  >
                    <AheadIcon className='size-[12px]' />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  },
);
