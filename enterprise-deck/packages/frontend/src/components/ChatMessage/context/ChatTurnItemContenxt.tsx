import { ChatTurnData } from '@verdent/shared';
import { createContext, useContext } from 'react';

const ChatTurnItemContext = createContext<ChatTurnData>({} as ChatTurnData);
const CreationCardReferencesContext = createContext<readonly CreationCardReference[]>([]);

export interface CreationCardReference {
  path?: string;
  url?: string;
}

export const ChatTurnItemProvider = ({
  turn,
  creationCardReferences = [],
  children,
}: {
  turn: ChatTurnData;
  creationCardReferences?: readonly CreationCardReference[];
  children: React.ReactNode;
}) => {
  return (
    <ChatTurnItemContext.Provider value={turn}>
      <CreationCardReferencesContext.Provider value={creationCardReferences}>
        {children}
      </CreationCardReferencesContext.Provider>
    </ChatTurnItemContext.Provider>
  );
};

export const useChatTurnItem = () => {
  const context = useContext(ChatTurnItemContext);
  return context;
};

export const useCreationCardReferences = () => {
  return useContext(CreationCardReferencesContext);
};
