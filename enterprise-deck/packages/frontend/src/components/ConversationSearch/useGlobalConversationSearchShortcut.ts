import { useEffect } from 'react';
import { appController } from '../../models/AppController';
import { conversationSearchService } from '../../services/ConversationSearch';

export function useGlobalConversationSearchShortcut(): void {
  useEffect(() => {
    return appController.shortcut.listenCommand('workbench.action.globalSearch', () =>
      conversationSearchService.show(),
    );
  }, []);
}
