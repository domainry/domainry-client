import { appViewModel } from '@/components/AppViewModel';
import { FileIcon } from '@/components/FileIcon';
import { appController } from '@/models/AppController';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { STANDALONE_WORKSPACE_ID } from '@/components/FileEditor/workspace/standaloneEditorIds';
import { ipcService } from '@/services/IPCService';
import { openFileIntent } from '@/services/editor/openFileIntent';
import { t } from '@lingui/core/macro';
import { ExpandLargeWindowIcon, Folder2Icon, SearchIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import type { ArtifactItem } from './artifactUtils';
import {
  collectSessionArtifacts,
  findArtifactProject,
  findProjectByFilePath,
  getArtifactFileName,
  resolveArtifactFilePath,
} from './artifactUtils';

interface ArtifactsTabProps {
  sessionId: string;
  session?: SessionModel;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
}

export const ArtifactsTab = observer(function ArtifactsTab({
  sessionId,
  session,
  project,
  workspace,
}: ArtifactsTabProps) {
  const [query, setQuery] = useState('');
  const [accessibleMtimes, setAccessibleMtimes] = useState<Map<string, number>>(new Map());

  const taskSessions = appController.allSessions
    .filter(s => s.id !== sessionId && s.orchestratorSessionId === sessionId)
    .map(s => ({
      session: s,
      projectName: appController.getProject(s.projectId)?.name ?? '',
    }));

  useEffect(() => {
    if (session) {
      void session.reloadHistoryIfNeeded();
    }
    for (const { session: s } of taskSessions) {
      void s.reloadHistoryIfNeeded();
    }
  }, [session?.id, taskSessions.map(t => t.session.id).join(',')]);

  const allArtifacts = useMemo(() => {
    if (!session) return [];
    return collectSessionArtifacts(session, project?.name ?? '', taskSessions).filter(
      item => !item.isDirectory,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.id,
    project?.name,
    session?.chatTurns.length,
    taskSessions.map(t => `${t.session.id}:${t.session.chatTurns.length}`).join(','),
  ]);

  useEffect(() => {
    if (!allArtifacts.length) return;
    let stale = false;

    void (async () => {
      const results = await Promise.all(
        allArtifacts.map(async a => {
          const fullPath = resolveArtifactFilePath(a);
          const taskProject =
            findArtifactProject(a.taskSessionId) ?? findProjectByFilePath(fullPath);
          if (!taskProject) return null;
          try {
            const stat = await ipcService.file.getFileStat(taskProject.id, fullPath);
            if (!stat || !stat.isFile) return null;
            return { path: fullPath, mtime: stat.mtime };
          } catch {
            return null;
          }
        }),
      );
      if (stale) return;
      const next = new Map<string, number>();
      for (const r of results) {
        if (!r) continue;
        const prev = next.get(r.path);
        if (prev === undefined || r.mtime > prev) {
          next.set(r.path, r.mtime);
        }
      }
      setAccessibleMtimes(next);
    })();

    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allArtifacts.map(a => `${resolveArtifactFilePath(a)}::${a.messageId}::${a.modifiedAt}`).join('|')]);

  const filtered = useMemo(() => {
    // Replace the user-message timestamp with the on-disk mtime so the
    // displayed/sorted time reflects when the file was actually written.
    const withMtime = allArtifacts
      .map(a => {
        const fullPath = resolveArtifactFilePath(a);
        const mtime = accessibleMtimes.get(fullPath);
        if (mtime === undefined) return null;
        return { ...a, modifiedAt: mtime };
      })
      .filter((a): a is ArtifactItem => a !== null)
      .sort((x, y) => y.modifiedAt - x.modifiedAt);
    if (!query.trim()) return withMtime;
    const q = query.toLowerCase();
    return withMtime.filter(
      a =>
        a.filePath.toLowerCase().includes(q) ||
        a.projectName.toLowerCase().includes(q) ||
        a.taskName.toLowerCase().includes(q),
    );
  }, [allArtifacts, query, accessibleMtimes]);

  const handleTaskClick = (taskSessionId: string) => {
    const task = resolveManagerTaskSnapshot(taskSessionId);
    if (!task) return;
    appController.managerSession.embeddedSessionPane.openTask(task);
    appViewModel.setActiveRightPanel('embedded', { persist: false });
  };

  const handleFileClick = (item: ArtifactItem) => {
    const fullPath = resolveArtifactFilePath(item);
    void openFileIntent({
      workspaceId: STANDALONE_WORKSPACE_ID,
      filePath: fullPath,
      delegateSystemOpen: true,
    });
  };

  const handleReveal = (item: ArtifactItem) => {
    void ipcService.fileExplorer.revealInFinder(item.filePath);
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  return (
    <div className='flex h-full flex-col items-center'>
      <div className='w-full max-w-[760px] px-3 pt-3 pb-2'>
        <div className='flex h-[32px] w-full items-center gap-1 rounded-[4px] border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 px-2'>
          <div className='flex shrink-0 items-center justify-center text-black-clear-35-v2'>
            <SearchIcon size={12} />
          </div>
          <input
            type='text'
            placeholder={t`Search`}
            value={query}
            onChange={e => setQuery(e.target.value)}
            className='min-w-0 flex-1 bg-transparent text-[12px] leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-25-v2 outline-none'
          />
        </div>
      </div>
      <div className='flex-1 overflow-y-auto w-full max-w-[760px]'>
        {filtered.length === 0 ? (
          <div className='flex flex-col items-center justify-center gap-2 py-12 text-black-clear-35-v2'>
            <Folder2Icon size={24} />
            <p className='text-[12px] leading-[18px]'>
              {query ? t`No matching files` : t`No artifacts yet`}
            </p>
          </div>
        ) : (
          <div className='flex flex-col p-2 gap-[2px]'>
            {filtered.map(item => (
              <div
                key={`${item.taskSessionId}::${item.filePath}`}
                className='flex items-start gap-1 px-3 py-[6px] rounded-[4px] hover:bg-black-clear-6-v2 transition-colors group'
              >
                <div className='flex flex-col w-[200px] flex-shrink-0 justify-center gap-[2px] min-w-0'>
                  <div
                    className='flex items-center gap-1 min-w-0 cursor-pointer'
                    onClick={() => handleFileClick(item)}
                  >
                    <div className='flex items-center justify-center size-[14px] flex-shrink-0'>
                      <FileIcon path={item.filePath} isDirectory={false} size={12} />
                    </div>
                    <span className='text-[12px] leading-[18px] text-black-clear-85-v2 truncate'>
                      {getArtifactFileName(item.filePath)}
                    </span>
                  </div>
                  <span className='text-[11px] leading-[16px] text-black-clear-45-v2 truncate'>
                    {formatTime(item.modifiedAt)}
                  </span>
                </div>

                <div className='flex flex-1 flex-col justify-center gap-[2px] min-w-0'>
                  {item.taskName ? (
                    (() => {
                      const taskExists = resolveManagerTaskSnapshot(item.taskSessionId) !== null;
                      const sessionName =
                        appController.allSessions.find(s => s.id === item.taskSessionId)?.name ??
                        item.taskName;
                      return (
                        <button
                          type='button'
                          disabled={!taskExists}
                          className={`text-left text-[12px] leading-[18px] truncate ${taskExists ? 'text-black-clear-85-v2 cursor-pointer' : 'text-black-clear-85-v2 cursor-default'}`}
                          title={sessionName}
                          onClick={e => {
                            if (taskExists) {
                              e.stopPropagation();
                              handleTaskClick(item.taskSessionId);
                            }
                          }}
                        >
                          {sessionName}
                        </button>
                      );
                    })()
                  ) : (
                    <span className='text-[12px] leading-[18px] text-black-clear-85-v2 truncate'>
                      —
                    </span>
                  )}
                  <span className='text-[11px] leading-[16px] text-black-clear-45-v2 truncate'>
                    {item.projectName || '—'}
                  </span>
                </div>

                <div className='flex w-[60px] flex-shrink-0 items-center justify-center self-stretch'>
                  <button
                    type='button'
                    className='flex items-center justify-center size-[14px] text-black-clear-45-v2 hover:text-black-clear-85-v2 transition-colors cursor-pointer'
                    onClick={e => {
                      e.stopPropagation();
                      handleFileClick(item);
                    }}
                    title={t`Open in editor`}
                  >
                    <ExpandLargeWindowIcon size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
