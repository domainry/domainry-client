import { useEffect, useState } from 'react';
import aiPersonaImage from '@/assets/images/manager-animated-title/ai-persona.png';
import decomposeTasksImage from '@/assets/images/manager-animated-title/decompose-tasks.png';
import executeInParallelImage from '@/assets/images/manager-animated-title/execute-in-parallel.png';
import learnYourPreferenceImage from '@/assets/images/manager-animated-title/learn-your-preference.png';
import workFromEverywhereImage from '@/assets/images/manager-animated-title/work-from-everywhere.png';
import './ManagerAnimatedTitle.css';

const COLLAPSE_DURATION_MS = 420;
const DISPLAY_DURATION_MS = 4800;

const ANIMATED_TITLES = [
  {
    text: 'customize your AI persona',
    colorClassName: 'text-status-success-success-v2',
    image: aiPersonaImage,
  },
  {
    text: 'decompose tasks',
    colorClassName: 'text-status-info-info-v2',
    image: decomposeTasksImage,
  },
  {
    text: 'execute in parallel',
    colorClassName: 'text-[#7864ff]',
    image: executeInParallelImage,
  },
  {
    text: 'work from everywhere',
    colorClassName: 'text-status-info-info-v2',
    image: workFromEverywhereImage,
  },
  {
    text: 'learn your preference',
    colorClassName: 'text-status-success-success-v2',
    image: learnYourPreferenceImage,
  },
] as const;

export function ManagerAnimatedTitle() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const activeTitle = ANIMATED_TITLES[activeIndex];

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        if (expanded) {
          setExpanded(false);
          return;
        }
        setActiveIndex(current => (current + 1) % ANIMATED_TITLES.length);
        setExpanded(true);
      },
      expanded ? DISPLAY_DURATION_MS : COLLAPSE_DURATION_MS,
    );

    return () => window.clearTimeout(timer);
  }, [expanded]);

  return (
    <p className='flex w-full min-w-0 items-center justify-center text-[18px] font-semibold leading-7 text-black-clear-85-v2'>
      <span className='flex min-w-0 max-w-full items-center'>
        <span className='shrink-0'>Let Verdent&nbsp;</span>
        <span
          className='inline-grid min-w-0 transition-[grid-template-columns,opacity] duration-[420ms] ease-in-out motion-reduce:transition-none'
          style={{
            gridTemplateColumns: expanded ? '1fr' : '0fr',
            opacity: expanded ? 1 : 0,
          }}
        >
          <span className='min-w-0 overflow-visible'>
            <span className={`flex min-w-0 items-center gap-1 ${activeTitle.colorClassName}`}>
              <span className='min-w-0 truncate'>{activeTitle.text}</span>
              <img
                key={activeTitle.text}
                src={activeTitle.image}
                alt=''
                className={`size-9 shrink-0 object-contain ${
                  expanded
                    ? 'manager-animated-title-image-enter'
                    : 'manager-animated-title-image-exit'
                }`}
                aria-hidden='true'
              />
            </span>
          </span>
        </span>
      </span>
    </p>
  );
}
