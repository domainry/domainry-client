import { useContext, useEffect, useState } from 'react';
import { WorkspaceRuntime } from './PraxisWorkspaceCapabilities.js';
import { workspaceIdFromPath, type GooseAcpRuntime } from './zcode/praxisAcpRuntime.js';
import { summarizeUsage } from './zcode/workspaceUsage.js';

const duration = (ms?: number) => ms === undefined ? '—' : (ms / 1000).toFixed(2) + ' 秒';

function Usage({ runtime, id }: { runtime: GooseAcpRuntime; id: string }) {
  const [days, setDays] = useState(7);
  const [result, setResult] = useState<Awaited<ReturnType<GooseAcpRuntime['workspaceUsage']>>>();
  const [request, refresh] = useState(0);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError(false);
    void runtime.workspaceUsage(id, request > 0)
      .then(value => { if (active) setResult(value); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [runtime, id, request]);
  const data = summarizeUsage(result?.rows ?? [], days);
  const total = data.completed + data.failed + data.cancelled + data.pending;
  return <>
    <div className="flex flex-wrap items-center gap-2">
      {[[1,'今天'],[7,'近 7 天'],[30,'近 30 天'],[0,'全部']].map(([n,label]) =>
        <button key={n} aria-pressed={days === n} className="rounded-md px-3 py-1.5 hover:bg-muted aria-pressed:bg-muted aria-pressed:font-semibold"
          onClick={() => setDays(Number(n))}>{label}</button>)}
      <button disabled={busy} className="ml-auto rounded-md border px-3 py-1.5 hover:bg-muted" onClick={() => refresh(i => i + 1)}>
        {busy ? '正在读取…' : result?.complete ? '刷新统计' : '加载完整历史'}
      </button>
    </div>
    {error && <p role="alert">统计读取失败，请检查工作区连接后重试。{result && '下方保留上次读取结果。'}</p>}
    {result && <>
      <p className="text-xs text-muted-foreground">{result.complete ? '工作区完整历史' : '仅已加载的历史，可能遗漏较早的对话'} · 按本地日期统计，共 {total} 轮</p>
      <dl className="grid grid-cols-2 gap-3 tabular-nums">
        {Object.entries({ 已完成: data.completed, 失败: data.failed, 已停止: data.cancelled, 尚未结束: data.pending,
          首段耗时中位数: duration(data.firstMs), 总耗时中位数: duration(data.totalMs) }).map(([name, value]) =>
          <div key={name} className="rounded-xl border p-4">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="mt-1 text-xl font-semibold">{value}</dd>
          </div>)}
      </dl>
      <p className="text-xs leading-5 text-muted-foreground">耗时从运行时受理开始计算，包含工具等待时间。总耗时只统计完成的轮次，首段耗时取其中有文字回复的 {data.replies} 轮。工作区未提供计费与额度数据。</p>
    </>}
  </>;
}

export function AppUsagePanel() {
  const runtime = useContext(WorkspaceRuntime);
  const [selected, select] = useState(() => workspaceIdFromPath(runtime?.primaryWorkspacePath()));
  const [spaces, setSpaces] = useState(() => runtime?.getWorkspaces() ?? []);
  useEffect(() => runtime?.onWorkspacesChanged(() => setSpaces(runtime.getWorkspaces())), [runtime]);
  const ready = spaces.filter(w => w.status === 'ready');
  const current = ready.find(w => w.workspaceId === selected) ?? ready[0];
  if (!runtime || !current) return <p>暂无就绪的工作区。</p>;
  return <section className="flex flex-col gap-4 py-3 text-sm">
    <label className="flex flex-wrap items-center gap-3 font-medium">工作区运行统计
      <select aria-label="统计工作区" className="max-w-full rounded-md border bg-transparent px-3 py-1.5"
        value={current.workspaceId} onChange={e => select(e.target.value)}>
        {ready.map(w => <option value={w.workspaceId} key={w.workspaceId}>{w.spec.displayName || w.workspaceId}</option>)}
      </select>
    </label>
    <Usage key={JSON.stringify([current.workspaceId,current.activeRuntimeId,current.createdAt])} runtime={runtime} id={current.workspaceId} />
  </section>;
}
export { formatAppUsageDuration } from '@/settings/usage-stats/AppUsagePanel';
