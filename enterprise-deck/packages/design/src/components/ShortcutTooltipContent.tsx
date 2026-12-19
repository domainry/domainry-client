import type { ComponentType, ReactNode } from 'react';
import { DeleteKeyIcon } from '../icons/DeleteKeyIcon';
import { MaccommandIcon } from '../icons/MaccommandIcon';
import { ShiftIcon } from '../icons/ShiftIcon';

interface ShortcutTooltipContentProps {
  label: ReactNode;
  shortcut?: string;
}

const keyIconMap: Record<string, ComponentType<{ size?: number | string; className?: string }>> = {
  '⌘': MaccommandIcon,
  '⇧': ShiftIcon,
  '⌫': DeleteKeyIcon,
};

function renderShortcutKeys(shortcut: string): ReactNode[] {
  // Supports both " + "-joined (e.g. "⌘ + ⇧ + B") and compact (e.g. "⌘⇧B") formats
  const keys = shortcut
    .split(' + ')
    .flatMap(part => (part.length > 1 && /[⌘⇧⌫⌃⌥]/.test(part) ? Array.from(part) : [part]));
  return keys.map((key, index) => {
    const Icon = keyIconMap[key];
    return (
      <kbd
        key={index}
        className={`flex h-5 shrink-0 items-center justify-center rounded-[4px] bg-black-clear-6-v2 font-sans text-[12px] font-normal leading-4 text-black-clear-65-v2 ${
          key.length <= 1 ? 'w-5' : 'min-w-5 px-1'
        }`}
      >
        {Icon ? <Icon size={12} className='shrink-0' /> : key}
      </kbd>
    );
  });
}

export function ShortcutTooltipContent({ label, shortcut }: ShortcutTooltipContentProps) {
  if (!shortcut) return label;

  return (
    <span className='flex items-center gap-3 whitespace-nowrap'>
      <span>{label}</span>
      {/* Tooltip content has 6px horizontal / 3px vertical padding; pull the keys
          3px right so the right gap matches the vertical gap */}
      <span className='-mr-[3px] flex items-center gap-0.5'>{renderShortcutKeys(shortcut)}</span>
    </span>
  );
}
