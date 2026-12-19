import type { QueuedMessage } from '@verdent/shared';
import React from 'react';
import { QueuedMessageItem } from './QueuedMessageItem';

interface InlineMessageQueueProps {
  testIdPrefix: string;
  messages: QueuedMessage[];
  isSessionIdle: boolean;
  hasPendingPickup: boolean;
  onSendNow: (id: string) => void;
  onRecall: (id: string) => void;
}

export const InlineMessageQueue: React.FC<InlineMessageQueueProps> = ({
  testIdPrefix,
  messages,
  isSessionIdle,
  hasPendingPickup,
  onSendNow,
  onRecall,
}) => {
  return (
    <div className='flex flex-col gap-2' data-testid={testIdPrefix}>
      {messages.map(item => (
        <QueuedMessageItem
          key={item.id}
          testIdPrefix={testIdPrefix}
          item={item}
          isSessionIdle={isSessionIdle}
          hasPendingPickup={hasPendingPickup}
          onSendNow={onSendNow}
          onRecall={onRecall}
        />
      ))}
    </div>
  );
};
