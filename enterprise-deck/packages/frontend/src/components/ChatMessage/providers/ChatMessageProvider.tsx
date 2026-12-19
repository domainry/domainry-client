import React from 'react';
import { ChatMessageContext, ChatMessageContextValue } from '../context/ChatMessageContext';

interface ChatMessageProviderProps {
  value: ChatMessageContextValue | null;
  children: React.ReactNode;
}

export const ChatMessageProvider: React.FC<ChatMessageProviderProps> = ({ value, children }) => {

  return (
    <ChatMessageContext.Provider value={value}>
      {children}
    </ChatMessageContext.Provider>
  );
};
