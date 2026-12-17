import { useCallback, useEffect, useRef, useState } from 'react';
import type { ZCodeTaskListQuery, ZCodeTaskListResult } from '@zcode/services';
import { useBaseWorkspaceServices } from '@/hooks/useWorkspaceServices.js';
import type { WorkspaceTabState } from '@/store/tabStore.js';

const empty: ZCodeTaskListResult = { items: [], total: 0, hasMore: false };

export function useGlobalTaskList(params: {
  kind: ZCodeTaskListQuery['kind'];
  scope?: 'host';
  enabled?: boolean;
  workspaceTabs: WorkspaceTabState[];
  sortBy: 'created' | 'updated';
  searchQuery: string;
  expanded: boolean;
  collapsedLimit: number;
}) {
  const { zcodeTaskService } = useBaseWorkspaceServices();
  const [result, setResult] = useState(empty);
  const [loading, setLoading] = useState(false);
  const serial = useRef(0);
  const enabled = params.enabled !== false && (params.scope === 'host' || params.workspaceTabs.length > 0);
  const query = JSON.stringify({
    kind: params.kind,
    workspaceScopes: params.scope ?? params.workspaceTabs.map(({ workspacePath }) => ({ workspacePath })),
    sortBy: params.sortBy,
    search: params.searchQuery.trim(),
    limit: params.expanded ? undefined : params.collapsedLimit,
  } satisfies ZCodeTaskListQuery);
  const refresh = useCallback(async () => {
    const revision = ++serial.current;
    if (!enabled) {
      setResult(empty);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const page = await zcodeTaskService.listTaskList(JSON.parse(query));
      if (revision === serial.current) setResult(page);
    } catch (error) {
      if (revision === serial.current) {
        setResult(empty);
        console.error('读取工作区任务失败', error);
      }
    } finally {
      if (revision === serial.current) setLoading(false);
    }
  }, [enabled, query, zcodeTaskService]);

  useEffect(() => {
    void refresh();
    const subscription = enabled
      ? zcodeTaskService.onDynamicWorkspaceEvent({ workspacePath: '' })(() => void refresh())
      : undefined;
    return () => {
      serial.current++;
      subscription?.dispose();
    };
  }, [refresh, enabled, zcodeTaskService]);

  return { ...result, loading, syncingRemoteWorkspaces: false, refresh };
}
