import { ClosureIcon } from '@verdent/design/icons';

export interface ChatboxQuotedMessage {
  author?: string;
  text: string;
}

export interface QuotedMessageBarViewProps {
  quoted: ChatboxQuotedMessage;
  onClear: () => void;
}

export function QuotedMessageBarView({ quoted, onClear }: QuotedMessageBarViewProps) {
  return (
    <div className='flex items-center gap-[9px] rounded-[4px] border border-black-clear-4-v2 bg-black-clear-4-v2 px-[4px] py-[2px] w-full'>
      <button
        type='button'
        className='flex shrink-0 cursor-pointer items-center justify-center text-black-clear-45-v2 transition-colors hover:text-black-clear-65-v2'
        onClick={onClear}
      >
        <ClosureIcon size={14} />
      </button>
      <p className='min-w-0 flex-1 truncate text-[13px] leading-[20px] text-black-clear-25-v2'>
        {quoted.author ? (
          <>
            <span className='font-semibold'>{`Reply to ${quoted.author} : `}</span>
            <span>{quoted.text}</span>
          </>
        ) : (
          <>
            <span className='font-semibold'>Reply: </span>
            <span>{quoted.text}</span>
          </>
        )}
      </p>
    </div>
  );
}
