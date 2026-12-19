import React from 'react';

interface ChatDateDividerProps {
  label: string;
}

/**
 * Centered cross-day time/date divider for the chat feed, Feishu-style.
 * Rendered at the top of a turn whenever it crosses a day boundary from the
 * previous turn.
 */
export const ChatDateDivider: React.FC<ChatDateDividerProps> = ({ label }) => {
  return (
    <div className='flex justify-center my-2 select-none'>
      <span className='text-xs text-black-clear-45-v2 whitespace-nowrap'>{label}</span>
    </div>
  );
};
