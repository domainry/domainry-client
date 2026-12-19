import { useContext } from 'react';
import { ChatMessageContext } from '../context/ChatMessageContext';

export const useChatMessageContext = () => {
  const context = useContext(ChatMessageContext);
  if (!context) {
    throw new Error('useChatMessageContext must be used within ChatMessageProvider');
  }
  return context;
};
