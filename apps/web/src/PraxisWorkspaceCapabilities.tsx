import { createContext, useContext, useEffect, useState } from 'react';
import { waitingForRuntime } from './zcode/workspaceTarget.js';
import type { AgentCatalog } from '@domainry/client-core';
import { type GooseAcpRuntime, workspaceIdFromPath } from './zcode/praxisAcpRuntime.js';

export const WorkspaceRuntime = createContext<GooseAcpRuntime | null>(null);

export function WorkspaceConnectionNotice() {
  const runtime = useContext(WorkspaceRuntime);
  const [waiting, setWaiting] = useState(() => waitingForRuntime(runtime?.getWorkspaces() ?? []));
  useEffect(() => runtime?.onWorkspacesChanged(() => setWaiting(waitingForRuntime(runtime.getWorkspaces()))), [runtime]);
  if (!waiting) return null;
  return <div role="status" className="pointer-events-none fixed left-1/2 top-12 z-50 -translate-x-1/2 rounded-xl border bg-background px-4 py-2 text-sm shadow-md">
    正在重连工作区，任务列表和模型暂不可用
  </div>;
}

export function Terminal({ onClose }: { onClose: () => void }) {
  return (
    <section className="flex h-full flex-col items-center justify-center gap-2 p-4 text-sm">
      <strong>工作区未开放交互式终端</strong>
      <p className="text-muted-foreground">需要运行命令时，可在对话中交给编程助手执行。</p>
      <button className="rounded-md border px-3 py-1" onClick={onClose}>关闭终端面板</button>
    </section>
  );
}

export function ModelProviderSection({ workspacePath }: { workspacePath: string }) {
  const runtime = useContext(WorkspaceRuntime);
  const id = workspaceIdFromPath(workspacePath);
  const workspace = runtime?.getWorkspaces().find(ws => ws.workspaceId === id);
  const available = workspace?.status === 'ready';
  const [result, setResult] = useState<AgentCatalog | null>();
  const [error, setError] = useState('');
  const [auth, setAuth] = useState('');
  const [attempt, refresh] = useState(0);
  useEffect(() => runtime?.onWorkspacesChanged(() => refresh(value => value + 1)), [runtime]);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError('');
    setAuth('');
    if (runtime && id && available) {
      runtime.workspaceAuthState(id).then(state => {
        if (!active) return;
        switch (state) {
          case 'authenticated': setAuth('已授权'); break;
          case 'awaiting_user': setAuth('等待授权'); break;
          case 'authenticating': setAuth('正在验证授权'); break;
          case 'failed': setAuth('授权失败'); break;
          case 'idle': setAuth('尚未连接'); break;
          default: setAuth('未能确认授权状态');
        }
      }).catch(() => { if (active) setAuth('未能确认授权状态'); });
      runtime.workspaceModels(id)
        .then(value => { if (active) setResult(value ?? null); })
        .catch(reason => {
          if (!active) return;
          if (reason?.status === 404) setError('当前运行时未提供模型列表接口，暂时只能使用工作区默认模型。');
          if (reason?.status === 409) setError('模型列表暂不可用，请在编程助手就绪后刷新。');
          setResult(null);
        });
    }
    return () => { active = false; };
  }, [runtime, id, attempt, available]);
  const catalog = result?.workspaceId === id ? result : null;
  if (id && runtime && !available) {
    return <section className="flex flex-col gap-4 p-5 text-sm">
      <h2 className="text-lg font-semibold">工作区模型</h2>
      <p role="status">工作区尚未就绪，连接恢复后会自动读取模型。</p>
    </section>;
  }
  return (
    <section className="flex flex-col gap-4 p-5 text-sm">
      <h2 className="text-lg font-semibold">工作区模型</h2>
      <p className="text-muted-foreground">{workspace?.spec.displayName ?? id} · {catalog?.provider ?? workspace?.spec?.codingAgentProvider ?? '工作区运行时'}</p>
      {id && runtime && <p role="status">编程助手 · {auth || '正在检查授权…'}</p>}
      {catalog ? <>
        <p>{catalog.canSwitch ? '在对话输入框中切换当前任务的模型。' : '当前工作区只提供一个模型。'}</p>
        <ul className="divide-y rounded-xl border">{catalog.models.map(model => (
          <li key={model} className="flex justify-between p-3">{model}{model === catalog.currentModelId && <span>默认</span>}</li>
        ))}</ul>
      </> : <p role="status">{!id || !runtime ? '请先选择工作区。' : result === undefined ? '正在读取模型…' :
        error || '运行时暂未返回模型列表。仍可使用工作区默认模型发起对话。'}</p>}
      {id && runtime && <button className="self-start rounded-md border px-3 py-1" disabled={result === undefined}
        onClick={() => refresh(value => value + 1)}>刷新模型</button>}
    </section>
  );
}
