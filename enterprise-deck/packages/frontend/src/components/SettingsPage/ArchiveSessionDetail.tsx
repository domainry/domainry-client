import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef } from 'react';

import { ArchivedSessionPanel } from '@/components/ArchivedSessionPanel';
import type { ChatboxController } from '@/components/Chatbox/ChatboxController';
import { SessionConversationSurface } from '@/components/SessionConversationSurface';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { SettingsDetailHeader } from './SettingsComponents';

export interface ArchiveDetailTarget {
  session: SessionModel;
  project: ProjectModel;
  workspace: WorkspaceModel;
  title: string;
}

interface ArchiveSessionDetailProps {
  target: ArchiveDetailTarget;
  onBack: () => void;
  onUnarchive: () => void;
}

/**
 * Read-only mirror of the archived conversation view, rendered as a settings
 * sub page. Reuses the shared conversation surface so the feed matches the
 * workbench, with the chatbox replaced by the archived footer panel.
 */
export const ArchiveSessionDetail = observer(function ArchiveSessionDetail({
  target,
  onBack,
  onUnarchive,
}: ArchiveSessionDetailProps) {
  useLingui();
  const { session, project, workspace, title } = target;
  const chatboxRef = useRef<ChatboxController>(null);

  useEffect(() => {
    void session.reloadHistoryIfNeeded();
  }, [session]);

  const handleSend = useCallback(async () => false, []);

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <SettingsDetailHeader title={title} backLabel={t`Back to archive`} onBack={onBack} />
      <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
        <SessionConversationSurface
          session={session}
          project={project}
          workspace={workspace}
          chatboxRef={chatboxRef}
          onSend={handleSend}
          btnType='send'
          chatboxData={session.chatboxData}
          cacheKey={`settings-archive-${session.id}`}
          scrollerId={`settings-archive-scroller-${session.id}`}
          hideChatbox
          readOnlyFeed
          chatboxReplacement={<ArchivedSessionPanel onUnarchive={onUnarchive} />}
          className='flex min-h-0 min-w-0 flex-1 flex-col'
          bodyClassName='relative min-h-0 min-w-0 w-full flex-1'
          footerClassName='mx-auto w-full max-w-[832px] px-4 pb-2 pt-0'
        />
      </div>
    </div>
  );
});
