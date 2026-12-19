import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from './icons';
import { Trans } from '@lingui/react/macro';

export const ExpandableDescription = ({ description }: { description: string }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [needsExpansion, setNeedsExpansion] = useState(false);
  const descriptionRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (isExpanded) return;

    const element = descriptionRef.current;
    if (!element) return;

    const updateOverflowState = () => {
      setNeedsExpansion(element.scrollHeight > element.clientHeight + 1);
    };

    updateOverflowState();
    if (typeof ResizeObserver === 'undefined') return;

    const resizeObserver = new ResizeObserver(updateOverflowState);
    resizeObserver.observe(element);
    return () => resizeObserver.disconnect();
  }, [description, isExpanded]);

  return (
    <div className='min-w-0'>
      <div ref={descriptionRef} className={isExpanded ? undefined : 'line-clamp-3'}>
        {description}
      </div>
      {(needsExpansion || isExpanded) && (
        <button
          type='button'
          aria-expanded={isExpanded}
          onClick={event => {
            event.stopPropagation();
            setIsExpanded(expanded => !expanded);
          }}
          className='mt-1 flex h-5 items-center gap-1 rounded-[4px] text-[14px] font-medium leading-5 text-black-clear-55-v2 transition-colors hover:text-black-clear-85-v2 focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-1'
        >
          {isExpanded ? <Trans>Collapse</Trans> : <Trans>Expand</Trans>}
          {isExpanded ? (
            <ChevronUpIcon className='size-4' />
          ) : (
            <ChevronDownIcon className='size-4' />
          )}
        </button>
      )}
    </div>
  );
};
