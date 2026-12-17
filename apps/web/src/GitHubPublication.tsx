import { useState } from 'react';
import type { PublicationInput, PublicationView } from '@domainry/client-core';

export function GitHubPublication({ request }: { request: (input: PublicationInput) => Promise<PublicationView> }) {
  const [view, setView] = useState<PublicationView>();
  const [selected, select] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(input: PublicationInput) {
    setBusy(true);
    setError('');
    try {
      const result = await request(input);
      if (input.action === 'publish' && !result.pull) throw new Error();
      if (input.action === 'list') select([]);
      setView(result);
    } catch (reason) {
      setView(undefined);
      const status = (reason as { status?: number })?.status;
      setError(input.action === 'publish' ? '未确认创建结果。请先检查治理审计和仓库 PR，避免重复提交。'
        : status === 503 ? '工作台发布尚未启用，请联系管理员。'
        : status === 409 ? '请确认工作区有未提交的更改，且最新一轮已完成。'
        : status === 400 ? '请选择未被截断的 UTF-8 文本文件。'
        : '无法读取发布预览，请检查工作区绑定及仓库权限。');
    } finally {
      setBusy(false);
    }
  }
  const button = 'rounded-md border px-3 py-1.5 hover:bg-muted disabled:opacity-50';
  return (
    <section className="space-y-2 border-b pb-3 text-xs" aria-label="受管 PR" aria-busy={busy}>
      {!view && <button className={button} disabled={busy} onClick={() => send({ action: 'list' })}>创建受管 PR</button>}
      {busy && <span role="status"> 正在核验…</span>}
      {error && <p role="alert">{error}</p>}
      {view && <>
        <p className="break-all font-medium">{view.repository} · {view.head.slice(0, 8)}</p>
        {view.pull ? <a className="underline" href={view.pull} target="_blank" rel="noreferrer">查看 GitHub PR ↗</a>
          : <>
            <p className="text-muted-foreground">{view.files ? '请核对完整文件内容，确认不含密钥。预览 5 分钟内有效，创建后仍需审批。'
              : '列出工作区当前新增和修改的文件，可能包含手工改动。仅支持普通文本。'}</p>
            {!view.paths?.length && <p>没有可发布的文件。</p>}
            {view.paths?.map(path => view.files
              ? <details key={path} open><summary className="break-all">{path}</summary>
                  <pre className="max-h-60 overflow-auto bg-muted p-2">{view.files[path]}</pre></details>
              : <label key={path} className="flex items-center gap-2 break-all">
                  <input type="checkbox" disabled={busy} checked={selected.includes(path)}
                    onChange={e => select(e.target.checked ? [...selected, path] : selected.filter(item => item !== path))} />
                  {path}
                </label>)}
            <div className="flex flex-wrap gap-2">
              {view.files && view.proof && view.until
                ? <button className={button} disabled={busy} onClick={() => send({ action: 'publish', paths: selected, proof: view.proof!, until: view.until! })}>确认创建 PR</button>
                : <button className={button} disabled={busy || !selected.length} onClick={() => send({ action: 'preview', paths: selected })}>预览所选文件</button>}
              <button disabled={busy} onClick={() => setView(undefined)}>取消</button>
            </div>
          </>}
      </>}
      {(view || error) && <p><a className="underline" href="/#code/repositories" target="_blank" rel="noreferrer">前往仓库治理 ↗</a></p>}
    </section>
  );
}
