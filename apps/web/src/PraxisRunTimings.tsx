import { GitHubPublication } from './GitHubPublication.js';
import { useContext, useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { WorkspaceRuntime } from './PraxisWorkspaceCapabilities.js';
import type { RunTiming } from './zcode/runTimings.js';

const status: Record<string, string> = {
  queued: '排队中', running: '运行中', awaiting_input: '等待输入',
  completed: '已完成', cancelled: '已停止', failed: '失败',
};
const duration = (ms?: number) => ms === undefined ? '—' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(2) + ' s';

export function ModelTrajectoryPane({ taskId, workspacePath, onClose }: {
  taskId: string; workspacePath: string; onClose?: () => void;
}) {
  const runtime = useContext(WorkspaceRuntime);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ id: string; path: string; rows?: RunTiming[]; error?: string }>();
  const current = result?.id === taskId && result.path === workspacePath ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const key = { id: taskId, path: workspacePath };
    setResult(undefined);
    if (!runtime) return;
    void runtime.watchSessionTimings(taskId, workspacePath, reload > 0, rows => {
      if (!controller.signal.aborted) setResult({ ...key, rows });
    }, controller.signal).catch(() => {
      if (!controller.signal.aborted) setResult({ ...key, error: '未能读取工作区记录，请检查连接后刷新。' });
    });
    return () => controller.abort();
  }, [runtime, taskId, workspacePath, reload]);

  const rows = current?.rows ?? [];
  const latest = rows[0];
  return (
    <section className="flex h-full min-h-0 flex-col text-sm">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <h2 className="mr-auto font-medium">工作区调用轨迹</h2>
        <button className="rounded p-1 hover:bg-muted" aria-label="刷新调用轨迹" disabled={!current}
          onClick={() => setReload(n => n + 1)}><RefreshCw size={15} /></button>
        {onClose && <button className="rounded p-1 hover:bg-muted" aria-label="关闭调用轨迹" onClick={onClose}><X size={16} /></button>}
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4">
        <p className="py-3 text-xs leading-5 text-muted-foreground">按运行时受理时间倒序排列。首段耗时从受理到收到第一段回复文字，包含工具等待时间。</p>
        {!rows.length && <p role="status" className="py-6 text-center text-muted-foreground">
          {!runtime ? '工作区不可用' : !current ? '正在读取…' : current.error ?? '暂无运行记录'}
        </p>}
        {runtime && latest?.status === 'completed' && (
          <GitHubPublication key={JSON.stringify([workspacePath, taskId, latest.runId])}
            request={input => runtime.githubPublication(taskId, workspacePath, latest.runId, input)} />
        )}
        <ol className="divide-y tabular-nums">
          {rows.map((row, i) => (
            <li key={rows.length - i} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="font-medium">第 {rows.length - i} 轮</strong>
                <time className="mr-auto text-xs text-muted-foreground">{new Date(row.started).toLocaleString('zh-CN', { hour12: false })}</time>
                <span className="text-xs">{status[row.status] ?? row.status}</span>
              </div>
              {row.provider && <p className="mt-1 break-all text-xs text-muted-foreground">
                {row.provider}{row.requestedModel && (row.requestedModel === 'current'
                  ? ' · 跟随默认' : ' · 请求模型 ' + row.requestedModel)}
              </p>}
              <dl className="mt-2 grid grid-cols-3 gap-2">
                {Object.entries({ 首段耗时: duration(row.firstTextMs), 总耗时: duration(row.totalMs), 文本更新: row.textUpdates }).map(([label, value]) => <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>)}
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
