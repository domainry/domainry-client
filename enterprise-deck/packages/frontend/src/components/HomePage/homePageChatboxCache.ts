import { ProjectModel } from '@/models/ProjectModel';
import { WorkspaceModel } from '@/models/WorkspaceModel';

import { ChatboxData } from '../Chatbox/ChatboxData';

export const homePageChatboxCache = {
  _chatboxData: null as ChatboxData | null,
  get chatboxData(): ChatboxData {
    if (!this._chatboxData) {
      this._chatboxData = new ChatboxData();
    }

    return this._chatboxData;
  },
  project: undefined as ProjectModel | undefined,
  workspace: undefined as WorkspaceModel | undefined,
  managerSessionId: undefined as string | undefined,
};
