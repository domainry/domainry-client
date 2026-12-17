import { useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  Cable,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  PackageOpen,
  PanelRightClose,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { WorkspaceRuntime } from './PraxisWorkspaceCapabilities.js';
import { pluginCatalog, pluginRequest } from './console_auth.js';
import { workspaceIdFromPath, type GooseAcpRuntime } from './zcode/praxisAcpRuntime.js';
import {
  approvedPlugins,
  clients,
  clientReports,
  clientStatus,
  installState,
  toolResult,
  type ClientReport,
  type EnterprisePlugin,
} from './zcode/enterpriseCatalog.js';
import './plugin-market.css';

const kinds: Record<string, string> = { skill: 'Skill', mcp: 'MCP', saas: 'SaaS', plugin_bundle: '插件包' };
type Props = { workspacePath?: string; onBack?: () => void; embedded?: boolean };
type Draft = { input?: string; tool?: string; result?: string; error?: string; reinstall?: boolean };
const id = (item: EnterprisePlugin) => JSON.stringify([item.key, item.digest]);

export default function PraxisPluginCatalog(props: Props) {
  const runtime = useContext(WorkspaceRuntime);
  const [, redraw] = useState(0);
  useEffect(() => runtime?.onWorkspacesChanged(() => redraw((n) => n + 1)), [runtime]);
  if (!runtime) return <p role="status">请先连接工作台。</p>;
  const workspace = workspaceIdFromPath(props.workspacePath);
  const targets = runtime.getWorkspaces().filter((w) => w.status === 'ready' && w.activeRuntimeId);
  const target = workspace
    ? targets.find((w) => w.workspaceId === workspace)
    : new Set(targets.map((w) => w.activeRuntimeId)).size === 1
      ? targets[0]
      : undefined;
  return (
    <Market
      {...props}
      runtime={runtime}
      workspace={target?.workspaceId}
      instance={target?.activeRuntimeId ?? undefined}
      name={target?.spec.displayName}
      key={JSON.stringify([
        runtime.session.tenantId,
        runtime.session.user.user_id,
        target?.workspaceId,
        target?.activeRuntimeId,
      ])}
    />
  );
}

function Market({
  runtime,
  workspace,
  instance,
  name,
  onBack,
  embedded,
}: Props & {
  runtime: GooseAcpRuntime;
  workspace?: string;
  instance?: string;
  name?: string;
}) {
  const [query, search] = useState('');
  const [kind, filter] = useState('');
  const [mine, setMine] = useState(false);
  const [checking, setChecking] = useState(true);
  const [client, setClient] = useState<keyof typeof clients | ''>('');
  const [revision, refresh] = useState(0);
  const [items, setItems] = useState<EnterprisePlugin[]>([]);
  const [lastDelivery, setLastDelivery] = useState('');
  const [reports, setReports] = useState<ClientReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [selected, select] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState('');
  const request = useRef<AbortController | null>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, runtime.lifetime]);
    setLoading(true);
    setChecking(true);
    setReports([]);
    setError('');
    setConnectionError('');
    setLastDelivery('');
    const catalog = pluginCatalog(runtime.controlUrl, runtime.session, signal).then((data) =>
      approvedPlugins(data, runtime.session.tenantId),
    );
    const status =
      workspace && instance
        ? runtime.control.workspacePlugins(workspace, instance, signal).then(clientReports)
        : Promise.resolve([]);
    void catalog.then(
      (list) => {
        if (signal.aborted) return;
        setLoading(false);
        setItems(list);
        const keys = new Set(list.map(id));
        setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => keys.has(k))));
      },
      (reason) => {
        if (signal.aborted) return;
        setLoading(false);
        setItems([]);
        setError(
          String(reason).includes('403')
            ? '当前账号没有插件目录访问权限。'
            : String(reason).includes('401')
              ? '插件目录授权已过期，请重新登录。'
              : '无法加载企业插件目录，请重试。',
        );
      },
    );
    void status.then(
      (targets) => {
        if (signal.aborted) return;
        setChecking(false);
        setReports(targets);
        setClient((previous) => (targets.some((c) => c.client === previous && c.available) ? previous : ''));
        if (!targets.some((c) => c.available))
          setConnectionError(workspace ? '当前容器没有可用的客户端。' : '请先打开一个已就绪的工作区。');
      },
      () => {
        if (signal.aborted) return;
        setChecking(false);
        setConnectionError('暂时无法读取容器状态，安装和试运行不可用。');
      },
    );
    return () => controller.abort();
  }, [runtime, workspace, instance, revision]);

  const term = query.toLowerCase().trim();
  const installed = items.filter((item) => installState(item, reports).mine);
  const byClient = (key: keyof typeof clients) =>
    installed.filter((item) =>
      reports.some((c) => c.client === key && c.available && Object.hasOwn(c.installed, item.key)),
    );
  function switchView(personal: boolean) {
    setMine(personal);
    setClient('');
    select('');
    search('');
    filter('');
  }
  const matches = (mine ? (client ? byClient(client) : installed) : items).filter(
    (item) =>
      (!kind || item.kind === kind) &&
      [item.name, item.description, item.key, kinds[item.kind] ?? item.kind].some((text) =>
        text.toLowerCase().includes(term),
      ),
  );
  const active = matches.find((i) => id(i) === selected);
  const draft = drafts[selected] ?? {};
  const skill = active?.kind === 'skill';
  const input = draft.input ?? (skill ? '' : '{}');
  const tool = active?.tools?.includes(draft.tool ?? '') ? draft.tool : active?.tools?.[0];
  function patch(key: string, changes: Draft) {
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...changes } }));
    setCopied('');
  }
  function open(item: EnterprisePlugin) {
    select(id(item));
    setCopied('');
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }));
  }
  function action(item: EnterprisePlugin) {
    if (!item.digest || !reports.some((c) => c.available)) return '详情';
    const state = installState(item, reports);
    if (drafts[id(item)]?.reinstall) return '重新安装';
    if (state.update) return '更新';
    if (state.complete && item.installed) return '使用';
    return state.current ? '补全安装' : '安装';
  }
  async function run(item: EnterprisePlugin, operation: 'install' | 'invoke') {
    if (!workspace || !instance || !item.digest || request.current || loading) return;
    const key = id(item);
    const controller = new AbortController();
    request.current = controller;
    const signal = AbortSignal.any([runtime.lifetime, controller.signal]);
    setBusy(key);
    patch(key, { error: '', result: '' });
    let delivering = false;
    try {
      const body: Record<string, unknown> = { package_sha256: item.digest };
      if (operation === 'install') Object.assign(body, { workspace, runtime: instance });
      else if (item.kind === 'skill') body.input = input;
      else {
        const args = JSON.parse(input);
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw new SyntaxError();
        body.tool = tool;
        body.arguments = args;
      }
      const data = await pluginRequest(runtime.controlUrl, runtime.session, signal, {
        operation,
        pluginKey: item.key,
        body: JSON.stringify(body),
      });
      if (signal.aborted) return;
      if (!data || typeof data !== 'object') throw Error();
      if (operation === 'install') {
        delivering = true;
        if (!(
          'package_sha256' in data &&
          data.package_sha256 === item.digest &&
          'plugin_key' in data &&
          data.plugin_key === item.key &&
          'ticket' in data &&
          typeof data.ticket === 'string' &&
          /^[a-f0-9]{64}$/.test(data.ticket) &&
          'tools' in data &&
          data.tools &&
          typeof data.tools === 'object'
        ))
          throw Error();
        const tools = Object.keys(data.tools).sort();
        const next = clientReports(
          await runtime.control.workspacePlugins(workspace, instance, signal, data.ticket),
        );
        if (signal.aborted) return;
        setReports(next);
        setLastDelivery(key);
        const state = installState(item, next);
        setItems((prev) =>
          prev.map((entry) => (entry === item ? { ...entry, installed: true, update: false, tools } : entry)),
        );
        patch(key, {
          reinstall: false,
          tool: '',
          error: state.complete ? '' : '部分客户端未能写入，请检查下方状态和已有配置。',
        });
      } else if ('result' in data && typeof data.result === 'string') {
        patch(key, { result: (skill ? data.result : toolResult(data.result)) || '执行完成' });
      } else throw Error();
    } catch (e) {
      if (signal.aborted) return;
      const msg = String(e);
      patch(key, {
        reinstall: msg.includes('409') || drafts[key]?.reinstall,
        error: delivering
          ? item.kind === 'mcp'
            ? '未能确认 MCP 安装。请刷新核对状态，并请管理员检查容器中的服务程序和授权工具是否匹配。'
            : '未能确认容器写入结果，请刷新核对客户端状态。'
          : e instanceof SyntaxError
            ? '请输入有效的 JSON 对象，例如 {}。'
            : msg.includes('409')
              ? '工具定义已变化，请重新安装。'
              : msg.includes('403')
                ? '授权或版本已变化，请刷新目录。'
                : msg.includes('401')
                  ? '登录已过期，请重新登录。'
                  : msg.includes('503')
                    ? '运行服务不可用，请联系管理员检查插件配置。'
                    : '操作未完成，请检查输入和网络后重试。',
      });
    } finally {
      request.current = null;
      setBusy('');
    }
  }
  function activate(item: EnterprisePlugin) {
    open(item);
    if (!['详情', '使用'].includes(action(item))) void run(item, 'install');
  }
  const blocked = loading || checking || !!busy;
  return (
    <section className="px-market text-sm" aria-label="员工插件市场">
      <header>
        {onBack && (
          <button onClick={onBack} aria-label="返回">
            <ArrowLeft size={16} />
          </button>
        )}
        <h1>{embedded ? '插件市场' : '企业插件'}</h1>
        <button className="px-refresh" disabled={blocked} onClick={() => refresh((v) => v + 1)}>
          <RefreshCw size={14} className={loading || checking ? 'animate-spin' : ''} />
          刷新
        </button>
      </header>
      <p className="px-muted">
        {mine ? '仅显示当前容器中已安装且你仍有权限使用的插件。' : '这里是企业已授权给你的插件。'}
        {name && ' 当前工作区「' + name + '」与同一容器中的其他工作区共享插件。'}
      </p>
      <div className="px-filters">
        <div className="px-switch">
          {['已授权', '我的插件'].map((label, i) => (
            <button key={label} aria-pressed={mine === !!i} onClick={() => switchView(!!i)}>
              {label}
              <span>
                {loading || error || (i && (checking || connectionError))
                  ? '—'
                  : i
                    ? installed.length
                    : items.length}
              </span>
            </button>
          ))}
        </div>
        <label>
          <Search size={15} />
          <input
            type="search"
            value={query}
            aria-label="搜索插件"
            placeholder="搜索名称或用途"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select value={kind} aria-label="插件类型" onChange={(e) => filter(e.target.value)}>
          <option value="">全部类型</option>
          {Object.entries(kinds).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {mine && !error && !checking && !connectionError && !loading && (
        <div className="px-clients" role="group" aria-label="按客户端筛选">
          <button
            aria-pressed={!client}
            onClick={() => {
              setClient('');
              select('');
            }}
          >
            全部客户端
          </button>
          {reports.map((c) => (
            <button
              key={c.client}
              aria-pressed={client === c.client}
              disabled={!c.available}
              onClick={() => {
                setClient(c.client);
                select('');
              }}
            >
              {clients[c.client]} <span>{c.available ? byClient(c.client).length : '未接入'}</span>
            </button>
          ))}
        </div>
      )}
      {!mine && !error && items.length > 0 && (connectionError || checking) && (
        <p className="px-message" role="status">
          {checking ? '正在核对容器安装状态…' : connectionError}
        </p>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : loading && !items.length ? (
        <p role="status">正在读取插件目录…</p>
      ) : mine && checking ? (
        <p role="status">正在读取容器中的插件…</p>
      ) : mine && connectionError ? (
        <div className="px-empty" role="status">
          <PackageOpen size={28} />
          <p>无法确认已安装的插件</p>
          <p className="px-muted">{connectionError}</p>
          <button onClick={() => switchView(false)}>查看已授权插件</button>
        </div>
      ) : !matches.length ? (
        <div className="px-empty">
          <PackageOpen size={28} />
          <p>
            {term || kind
              ? '没有匹配的插件'
              : mine
                ? client
                  ? clients[client] + ' 中暂无可用的已安装插件'
                  : '当前容器暂无可用的已安装插件'
                : '暂无授权插件'}
          </p>
          {!term && !kind && !mine && (
            <p className="px-muted">请联系企业管理员发布插件并为你开通使用权限。</p>
          )}
          {(term || kind || mine) && (
            <button
              onClick={() => {
                search('');
                filter('');
                if (!term && !kind) switchView(false);
              }}
            >
              {term || kind ? '清空筛选' : '查看已授权插件'}
            </button>
          )}
        </div>
      ) : (
        <div className="px-layout" data-open={!!active}>
          <ul>
            {matches.map((item) => {
              const Icon =
                ({ skill: Sparkles, mcp: Cable, saas: Cloud } as Record<string, typeof Blocks>)[item.kind] ??
                Blocks;
              const state = installState(item, reports);
              const key = id(item);
              return (
                <li key={key} data-selected={key === selected}>
                  <button className="px-summary" aria-expanded={key === selected} onClick={() => open(item)}>
                    <span className="px-logo" data-kind={item.kind}>
                      <Icon size={20} />
                    </span>
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {[
                          kinds[item.kind] ?? item.kind,
                          item.version && 'v' + item.version,
                          state.update
                            ? '待更新'
                            : state.current
                              ? state.complete
                                ? '已安装'
                                : '部分安装'
                              : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                      {mine ? (
                        <span className="px-desc">
                          {reports
                            .filter((c) => c.available && Object.hasOwn(c.installed, item.key))
                            .map((c) => clients[c.client])
                            .join(' · ')}
                        </span>
                      ) : (
                        item.description && <span className="px-desc">{item.description}</span>
                      )}
                    </span>
                  </button>
                  <button
                    className={action(item) === '详情' ? 'px-more' : 'px-action'}
                    disabled={blocked && action(item) !== '详情' && action(item) !== '使用'}
                    onClick={() => activate(item)}
                  >
                    {busy === key ? '处理中…' : action(item)}
                    {action(item) === '详情' && <ChevronRight size={14} />}
                  </button>
                </li>
              );
            })}
          </ul>
          {active && (
            <aside key={selected} ref={panel} aria-label={active.name}>
              <header>
                <h2>{active.name}</h2>
                <button aria-label="收起详情" onClick={() => select('')}>
                  <PanelRightClose size={16} />
                </button>
              </header>
              <p className="px-muted">{active.description || active.key}</p>
              {draft.error && <p role="alert">{draft.error}</p>}
              {!active.digest ? (
                <p className="px-message">此条目没有可分发的 Skill 或 MCP 安装包。</p>
              ) : (
                <>
                  <h3>客户端安装状态</h3>
                  {!reports.length && (
                    <p className="px-muted">{checking ? '正在核对安装状态…' : connectionError}</p>
                  )}
                  {reports.map((c) => (
                    <div className="px-client" key={c.client}>
                      {clients[c.client]}
                      <span>
                        {lastDelivery === selected && c.failed ? '写入失败' : clientStatus(active, c)}
                      </span>
                    </div>
                  ))}
                  {action(active) !== '详情' && action(active) !== '使用' && (
                    <button disabled={blocked} className="px-action" onClick={() => activate(active)}>
                      {busy === selected ? '正在安装…' : action(active)}
                    </button>
                  )}
                  {installState(active, reports).current > 0 && active.installed && !draft.reinstall && (
                    <>
                      <h3>工作台试运行</h3>
                      {!skill && !active.tools?.length ? (
                        <p className="px-muted">当前没有授权工具。</p>
                      ) : (
                        <>
                          {!skill &&
                            (active.tools?.length === 1 ? (
                              <p>调用工具 · {tool}</p>
                            ) : (
                              <label>
                                调用工具
                                <select
                                  value={tool}
                                  disabled={blocked}
                                  onChange={(e) =>
                                    patch(selected, {
                                      tool: e.target.value,
                                      input: '{}',
                                      result: '',
                                      error: '',
                                    })
                                  }
                                >
                                  {active.tools?.map((t) => (
                                    <option key={t}>{t}</option>
                                  ))}
                                </select>
                              </label>
                            ))}
                          <label>
                            {skill ? '输入内容' : '工具参数（JSON 对象）'}
                            <textarea
                              disabled={busy === selected}
                              rows={4}
                              value={input}
                              placeholder={skill ? '输入需要处理的内容' : '{}'}
                              onChange={(e) =>
                                patch(selected, { input: e.target.value, result: '', error: '' })
                              }
                            />
                          </label>
                          <button
                            className="px-action"
                            disabled={blocked || !input.trim() || (!skill && !tool)}
                            onClick={() => void run(active, 'invoke')}
                          >
                            {busy === selected ? '执行中…' : skill ? '运行 Skill' : '调用工具'}
                          </button>
                        </>
                      )}
                      {draft.result && (
                        <>
                          <header>
                            <h3>运行结果</h3>
                            <button
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(draft.result!);
                                  setCopied(selected);
                                } catch {
                                  patch(selected, { error: '复制失败，请手动选择结果。' });
                                }
                              }}
                            >
                              {copied === selected ? <Check size={14} /> : <Copy size={14} />}复制
                            </button>
                          </header>
                          <pre role="status">{draft.result}</pre>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </aside>
          )}
        </div>
      )}
    </section>
  );
}
