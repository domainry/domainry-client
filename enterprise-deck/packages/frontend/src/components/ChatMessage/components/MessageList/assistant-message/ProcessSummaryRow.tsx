import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

interface ProcessSummaryRowProps {
  label: ReactNode;
  isCollapsed: boolean;
  canToggle: boolean;
  onToggle: () => void;
}

export function ProcessSummaryRow({
  label,
  isCollapsed,
  canToggle,
  onToggle,
}: ProcessSummaryRowProps) {
  return (
    <button
      type='button'
      data-readonly-feed-interaction='allow'
      className='flex w-full items-center gap-1 border-b-[0.5px] border-border-clear-10-6-v2 pt-1 pb-1.5 text-sm leading-5 text-black-clear-45-v2 outline-none transition-colors duration-150 enabled:hover:text-black-clear-65-v2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black-clear-25-v2 disabled:cursor-default motion-reduce:transition-none'
      disabled={!canToggle}
      aria-expanded={canToggle ? !isCollapsed : undefined}
      onClick={onToggle}
    >
      <span className='whitespace-nowrap'>{label}</span>
      {canToggle && (
        <ChevronRight
          size={14}
          className={`transition-transform duration-150 motion-reduce:transition-none ${!isCollapsed ? 'rotate-90' : ''}`}
        />
      )}
    </button>
  );
}
