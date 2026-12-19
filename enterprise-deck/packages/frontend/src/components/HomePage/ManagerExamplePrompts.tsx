import type { ChatTurnData } from '@verdent/shared';
import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowRightFilledIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';

import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import {
  type ManagerExamplePromptImageKey,
  managerExamplePromptAssets,
} from './managerExamplePromptAssets';

interface ManagerExamplePromptConfig {
  id: string;
  title: ReturnType<typeof msg>;
  tags: Array<string | ReturnType<typeof msg>>;
  prompt: ReturnType<typeof msg>;
  imageKey: ManagerExamplePromptImageKey;
}

interface ManagerExamplePromptsProps {
  chatTurns: ChatTurnData[];
  onSelect: (prompt: string) => void;
}

const canLogDeckPromptGuideTelemetry = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (window as { verdentIPC?: unknown }).verdentIPC != null;
};

const logPromptGuideDisplay = () => {
  if (!canLogDeckPromptGuideTelemetry()) return;
  try {
    telemetryService.log(LogEntry.promptGuide, {
      from: 'manager',
      page: 'manager',
      type: 'display',
    });
  } catch (error) {
    console.warn('Prompt guide display telemetry error:', error);
  }
};

const logPromptGuideClick = (promptName: string) => {
  if (!canLogDeckPromptGuideTelemetry()) return;
  try {
    telemetryService.log(LogEntry.promptGuide, {
      from: 'manager',
      page: 'manager',
      type: 'click',
      ext: {
        prompt_name: promptName,
      },
    });
  } catch (error) {
    console.warn('Prompt guide click telemetry error:', error);
  }
};

const prompts: ManagerExamplePromptConfig[] = [
  {
    id: 'saas-app',
    title: msg`Build a SaaS app`,
    tags: ['SaaS', 'Web'],
    prompt: msg`Build a simple SaaS dashboard for small business owners to manage customer inquiries, tasks, and weekly performance, with login, charts, pricing plans, and a clean trustworthy design.`,
    imageKey: 'saas-app',
  },
  {
    id: 'ecommerce',
    title: msg`Build an E-commerce`,
    tags: [msg`E-commerce`, msg`Fashion`],
    prompt: msg`Build a premium women's fashion and streetwear e-commerce website featuring curated collections, new arrivals, trending styles, wishlists, secure checkout, customer accounts, order tracking, and personalized recommendations. Integrate Stripe for payments and create a seamless, secure, and brand-driven online shopping experience.`,
    imageKey: 'ecommerce',
  },
  {
    id: 'landing-page',
    title: msg`Build a Landing Page Website`,
    tags: [msg`International`, msg`Elegant`],
    prompt: msg`Create a unique and visually striking landing page for an AI assistant that turns missed leads into booked customers. Focus on strong branding, creative layouts, engaging interactions, and a memorable narrative. Include benefits, use cases, testimonials, pricing, FAQ, and a clear CTA. Avoid generic SaaS patterns and create a design that feels fresh, modern, and distinctive. `,
    imageKey: 'landing-page',
  },
];

export const ManagerExamplePrompts = observer(function ManagerExamplePrompts({
  chatTurns,
  onSelect,
}: ManagerExamplePromptsProps) {
  const { i18n } = useLingui();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isNarrow, setIsNarrow] = useState(false);
  const hasUserMessage = chatTurns.some(
    turn => turn.userMessageType === 'input' && turn.userMessage !== null,
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateWidth = () => {
      setIsNarrow(container.getBoundingClientRect().width < 550);
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, [hasUserMessage]);

  useEffect(() => {
    if (hasUserMessage) return;
    logPromptGuideDisplay();
  }, [hasUserMessage]);

  if (hasUserMessage) {
    return null;
  }

  return (
    <div ref={containerRef} className='mt-5 w-full max-w-[832px] overflow-hidden pb-2'>
      <div className={`grid gap-4 ${isNarrow ? 'grid-cols-1' : 'grid-cols-3'}`}>
        {prompts.map(prompt => {
          const title = i18n._(prompt.title);
          const tags = prompt.tags.map(tag => (typeof tag === 'string' ? tag : i18n._(tag)));
          const promptText = i18n._(prompt.prompt);

          return (
            <button
              key={prompt.id}
              type='button'
              className='group flex min-w-0 flex-col gap-4 overflow-hidden rounded-[10px] border border-border-clear-6-4-v2 bg-background-deck-home-modal-v2 px-1 pb-4 pt-1 text-left'
              onClick={() => {
                logPromptGuideClick(prompt.id);
                onSelect(promptText);
              }}
            >
              <div className='aspect-[414/232] w-full overflow-hidden rounded-[6px]'>
                <img
                  src={managerExamplePromptAssets[prompt.imageKey]}
                  alt=''
                  aria-hidden
                  className='h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                />
              </div>
              <div className='flex flex-col gap-2 px-2.5'>
                <div className='flex items-center justify-between gap-2'>
                  <span className='line-clamp-1 text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                    {title}
                  </span>
                  <ArrowRightFilledIcon
                    size={16}
                    className='shrink-0 text-black-clear-85-v2 opacity-0 transition-opacity group-hover:opacity-100'
                  />
                </div>
                <div className='flex flex-wrap gap-2'>
                  {tags.map(tag => (
                    <span
                      key={tag}
                      className='rounded-[4px] bg-black-clear-4-v2 px-1.5 py-px text-[11px] leading-[16px] text-black-clear-45-v2'
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});
