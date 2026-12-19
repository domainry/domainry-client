import { TimeLineIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design/v2';
import dayjs from 'dayjs';

interface MessageTimestampProps {
  timestamp: number;
  className?: string;
}

export function formatMessageTime(ts: number): string {
  const messageDate = dayjs(ts);
  const today = dayjs().startOf('day');

  if (messageDate.isSame(today, 'day') || messageDate.isAfter(today)) {
    return messageDate.format('HH:mm');
  } else if (messageDate.isSame(today, 'year')) {
    return messageDate.format('MMM DD, HH:mm');
  } else {
    return messageDate.format('MMM DD, YYYY HH:mm');
  }
}

export function MessageTimestamp({ timestamp, className }: MessageTimestampProps) {
  const formattedTime = formatMessageTime(timestamp);

  return (
    <Tooltip content={formattedTime}>
      <span
        className={`flex h-5 items-center gap-1 text-[11px] leading-4 text-black-clear-45-v2 ${className ?? ''}`}
      >
        <TimeLineIcon size={14} />
        <span>{formattedTime}</span>
      </span>
    </Tooltip>
  );
}
