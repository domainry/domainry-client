import { useContext, useEffect } from 'react';
import { SessionPane as ChatPane, type SessionPaneProps } from '@/v4/SessionPane';
import { dismissToast, toast } from '@/components/ui/toast.js';
import { WorkspaceRuntime } from './PraxisWorkspaceCapabilities.js';

export type { SessionPaneProps };

export function SessionPane(props: SessionPaneProps) {
  const runtime = useContext(WorkspaceRuntime);
  const { focused = true, workspacePath, sessionId, readOnly, remoteSessionId } = props;
  useEffect(() => {
    if (!focused || readOnly || remoteSessionId) return;
    if (!runtime) return;
    const lifetime = new AbortController();
    let notice: number | undefined;
    const load = async () => {
      if (notice !== undefined) dismissToast(notice);
      notice = undefined;
      const result = await runtime.focusModels(workspacePath, sessionId ?? undefined, lifetime.signal);
      if (lifetime.signal.aborted || result !== 'unavailable') return;
      notice = toast('模型列表暂时无法加载，草稿已保留。', {
        variant: 'warning', actionLabel: '重新加载', onAction: load, durationMs: 15000,
      });
    };
    const reconnect = () => { if (notice !== undefined) void load(); };
    const unwatch = runtime.watchModelWorkspace(workspacePath, sessionId ?? undefined, load);
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    void load();
    return () => {
      unwatch();
      lifetime.abort();
      if (notice !== undefined) dismissToast(notice);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
    };
  }, [runtime, focused, workspacePath, sessionId, readOnly, remoteSessionId]);
  return <ChatPane {...props} />;
}
