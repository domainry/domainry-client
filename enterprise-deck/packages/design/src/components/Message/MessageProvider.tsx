import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Message, MessageData } from './MessageController';
import { MessageItem } from './MessageItem';

interface RenderedMessage extends MessageData {
  isClosing: boolean;
}

export const MessageProvider: React.FC = () => {
  const [messages, setMessages] = useState<RenderedMessage[]>([]);
  const pendingReplacementsRef = useRef(new Map<string, MessageData>());

  const handleClose = useCallback((id: string) => {
    setMessages(prev =>
      prev.map(message =>
        message.id === id ? { ...message, isClosing: true } : message,
      ),
    );
  }, []);

  const handleExited = useCallback((id: string) => {
    setMessages(prev => {
      const exitedMessage = prev.find(message => message.id === id);
      const remainingMessages = prev.filter(message => message.id !== id);
      if (!exitedMessage?.key) return remainingMessages;

      const replacement = pendingReplacementsRef.current.get(exitedMessage.key);
      if (!replacement) return remainingMessages;

      pendingReplacementsRef.current.delete(exitedMessage.key);
      return [...remainingMessages, { ...replacement, isClosing: false }];
    });
  }, []);

  useEffect(() => {
    const unsubscribeMessage = Message.subscribe((newMessage: MessageData) => {
      setMessages(prev => {
        const existingMessage = newMessage.key
          ? prev.find(message => message.key === newMessage.key)
          : undefined;
        if (!existingMessage || !newMessage.key) {
          return [...prev, { ...newMessage, isClosing: false }];
        }

        pendingReplacementsRef.current.set(newMessage.key, newMessage);
        return prev.map(message =>
          message.id === existingMessage.id ? { ...message, isClosing: true } : message,
        );
      });
    });
    const unsubscribeClose = Message.subscribeClose(handleClose);
    return () => {
      unsubscribeMessage();
      unsubscribeClose();
      pendingReplacementsRef.current.clear();
    };
  }, [handleClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className='fixed top-12 left-1/2 -translate-x-1/2 z-[100010] flex flex-col items-center pointer-events-none'
      data-testid='message-provider'
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      {messages.map(msg => (
        <div
          key={msg.id}
          className='pointer-events-auto'
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <MessageItem
            id={msg.id}
            type={msg.type}
            content={msg.content}
            duration={msg.duration}
            isClosing={msg.isClosing}
            onClose={handleClose}
            onExited={handleExited}
          />
        </div>
      ))}
    </div>,
    document.body,
  );
};
