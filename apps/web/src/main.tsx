import { requiresWorkspaceLogin, workspaceRetryDelay, workspaceStartupMessage } from './zcode/workspaceTarget.js';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import '@zcode/ui/styles.css';
import './zcode/tauri-overrides.css';
import {
  IdentityChallengeRequired,
  defaultConsoleUrl,
  isDesktopShell,
  isSameOriginWebMode,
  login as authLogin,
  refresh as authRefresh,
  verifyProvider as authVerifyProvider,
  type IdentityProviderChallenge,
  type IdentitySession,
} from './console_auth.js';
import { GooseAcpRuntime } from './zcode/praxisAcpRuntime.js';
import { PraxisLoadingScreen, PraxisLoginScreen } from './zcode/PraxisLoginScreen.js';
import { LocalDevWorkbench, type ExecutionMode } from './LocalDevWorkbench.js';

const CONTROL_URL_KEY = 'domainry:control-url';
const EXECUTION_MODE_KEY = 'praxis:execution-mode';

const isDesktop = isDesktopShell();
const isMacDesktop = isDesktop && navigator.userAgent.includes('Mac');
const isWindowsDesktop = isDesktop && navigator.userAgent.includes('Windows');

const savedTheme = localStorage.getItem('zcode-theme') ?? 'zai-dark';
const dark =
  savedTheme === 'dark' ||
  savedTheme === 'zai-dark' ||
  (savedTheme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);

document.documentElement.classList.toggle('dark', dark);
document.documentElement.classList.toggle('theme-zai-dark', dark);
document.documentElement.classList.toggle('theme-zai-light', !dark);
if (isDesktop) {
  document.documentElement.classList.toggle('platform-mac-desktop', isMacDesktop);
  document.documentElement.classList.toggle('platform-windows-desktop', isWindowsDesktop);
  document.documentElement.classList.toggle(
    'platform-linux-desktop',
    !isMacDesktop && !isWindowsDesktop,
  );
}

function initialControlUrl(): string {
  const defaultUrl = defaultConsoleUrl();
  if (!isDesktop && window.location.port !== '4173' && /^https?:\/\//.test(window.location.origin)) {
    return defaultUrl;
  }
  return (localStorage.getItem(CONTROL_URL_KEY)?.trim() || defaultUrl).replace(/\/$/, '');
}

const loadWorkbench = () => import('./workbench.js');

function PraxisZCodeBootstrap() {
  const [initialUrl] = React.useState(initialControlUrl);
  const [controlUrl, setControlUrl] = React.useState(initialUrl);
  const [authLoading, setAuthLoading] = React.useState(true);
  const [mounted, setMounted] = React.useState<import('./workbench.js').MountedZCode | null>(null);
  const [activeSession, setActiveSession] = React.useState<{ url: string; session: IdentitySession } | null>(null);
  const [cloudSummary, setCloudSummary] = React.useState<{
    loaded: boolean;
    hasInstance: boolean;
    stateLabel: string;
    specLabel: string;
  }>({ loaded: false, hasInstance: false, stateLabel: '检测中', specLabel: '' });
  // B01/C01: Never let stale localStorage override Control's enterprise placement decision.
  const [executionMode, setExecutionMode] = React.useState<ExecutionMode | null>(null);
  const [challenge, setChallenge] = React.useState<IdentityProviderChallenge | null>(null);
  const [account, setAccount] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [code, setCode] = React.useState('');
  const [reconnecting, setReconnecting] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [restoreAttempt, setRestoreAttempt] = React.useState(0);
  const [retryRestore, setRetryRestore] = React.useState(false);
  const [retrySession, setRetrySession] = React.useState<{ url: string; session: IdentitySession; attempts: number; delay?: number } | null>(null);

  const bootWithSession = React.useCallback(
    async (targetUrl: string, session: IdentitySession, attempts = 0) => {
      const runtime = new GooseAcpRuntime(targetUrl, session);
      try {
        const [workbench] = await Promise.all([loadWorkbench(), runtime.bootstrap()]);
        setRetrySession(null);
        setMounted(workbench.mount(runtime, () => {
          runtime.close();
          setMounted(null);
        }));
      } catch (err) {
        runtime.close();
        const delay = workspaceRetryDelay(err, attempts);
        setRetrySession(requiresWorkspaceLogin(err) ? null : { url: targetUrl, session, attempts, delay });
        setError(workspaceStartupMessage(err, delay !== undefined));
      }
    },
    [],
  );

  React.useEffect(() => {
    let cancelled = false;
    setAuthLoading(true);
    setRetryRestore(false);
    setError(null);
    void authRefresh(initialUrl)
      .then(async session => {
        if (cancelled) return;
        setActiveSession({ url: initialUrl, session });
        if (!isDesktop) {
          setExecutionMode('cloud');
          await bootWithSession(initialUrl, session);
          return;
        }
        // B01/C01: Follow Control's enterprise execution-placement decision instead of overriding with stale local storage.
        try {
          const res = await fetch(`${initialUrl.replace(/\/$/, '')}/api/code/v1/execution-placement`, {
            credentials: 'include',
            headers: session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : undefined,
          });
          if (res.ok) {
            const decision = (await res.json()) as { mode?: string; allowLocal?: boolean; hasCloudRuntime?: boolean };
            if (!cancelled && decision.mode === 'local' && decision.allowLocal && !decision.hasCloudRuntime) {
              setExecutionMode('local');
              return;
            }
          }
        } catch {
          // Fall back to home selector if placement endpoint is unreachable
        }
      })
      .catch((err) => {
        if (!cancelled && /（50[234]）|身份请求失败|failed to fetch|load failed/i.test(String(err))) {
          setRetryRestore(true);
          setError('暂时无法恢复登录状态，请检查网络后重新连接。');
        }
        if (!cancelled) setMounted(null);
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bootWithSession, initialUrl, restoreAttempt]);

  React.useEffect(() => {
    if (!mounted) return;
    const onUnload = () => mounted.runtime.close();
    window.addEventListener('beforeunload', onUnload, { once: true });
    return () => {
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [mounted]);

  React.useEffect(() => {
    if (authLoading || mounted) return;
    const timer = window.setTimeout(() => void loadWorkbench().catch(() => {}), 250);
    return () => window.clearTimeout(timer);
  }, [authLoading, mounted]);

  React.useEffect(() => {
    if (!retrySession?.delay || submitting || mounted || authLoading) return;
    const timer = window.setTimeout(() => {
      setSubmitting(true);
      void bootWithSession(retrySession.url, retrySession.session, retrySession.attempts + 1)
        .finally(() => setSubmitting(false));
    }, retrySession.delay);
    return () => window.clearTimeout(timer);
  }, [retrySession, submitting, mounted, authLoading, bootWithSession]);

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    void loadWorkbench().catch(() => {});
    setError(null);
    try {
      if (retryRestore) {
        setRestoreAttempt(attempt => attempt + 1);
        return;
      }
      if (retrySession) {
        await bootWithSession(retrySession.url, retrySession.session);
        return;
      }
      const targetUrl = controlUrl.trim().replace(/\/$/, '') || defaultConsoleUrl();
      localStorage.setItem(CONTROL_URL_KEY, targetUrl);
      const session = challenge
        ? await authVerifyProvider(targetUrl, challenge.provider, challenge.state, code.trim())
        : await authLogin(targetUrl, account.trim(), password, () => setReconnecting(true));
      setChallenge(null);
      setPassword('');
      setCode('');
      setActiveSession({ url: targetUrl, session });
      if (!isDesktop) {
        setExecutionMode('cloud');
        await bootWithSession(targetUrl, session);
        return;
      }
      // B01/C01: Query Control's authoritative execution-placement policy after manual login too.
      try {
        const res = await fetch(`${targetUrl}/api/code/v1/execution-placement`, {
          credentials: 'include',
          headers: session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : undefined,
        });
        if (res.ok) {
          const policy = (await res.json()) as { mode?: string; allowLocal?: boolean };
          if (policy.mode === 'local' && policy.allowLocal) {
            setExecutionMode('local');
            return;
          }
          if (policy.mode === 'cloud') {
            setExecutionMode('cloud');
            await bootWithSession(targetUrl, session);
            return;
          }
        }
      } catch {
        // Leave executionMode=null so the unified home card surfaces cloud status & error clearly without silently switching modes.
      }
    } catch (err) {
      if (err instanceof IdentityChallengeRequired) {
        setChallenge(err.challenge);
      } else {
        const message = err instanceof Error ? err.message : String(err);
        if (/\b50[234]\b/.test(message)) {
          setError('企业控制台暂时不可用，请稍后重试。');
        } else if (/401|invalid_credentials/.test(message)) {
          setError(challenge ? '验证码无效或已过期，请重试。' : '账号或密码不正确，请重新输入。');
        } else if (/Failed to fetch|Load failed|身份请求失败|timeout/i.test(message)) {
          setError('无法连接企业控制台，请检查下方地址和网络。');
        } else {
          setError(message);
        }
      }
    } finally {
      setReconnecting(false);
      setSubmitting(false);
    }
  };

  React.useEffect(() => {
    if (!activeSession || mounted || executionMode !== null) return;
    let cancelled = false;
    const base = activeSession.url.replace(/\/$/, '');
    void fetch(`${base}/api/projects/delivery`, {
      credentials: 'include',
      headers: activeSession.session.accessToken
        ? { authorization: `Bearer ${activeSession.session.accessToken}` }
        : undefined,
    })
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const plan = (await res.json()) as {
          Machines?: Record<string, { State?: string; CPU?: number; MemoryBytes?: number; VolumeBytes?: number }>;
        };
        const mine = plan.Machines?.[activeSession.session.userId];
        if (cancelled) return;
        if (!mine) {
          setCloudSummary({ loaded: true, hasInstance: false, stateLabel: '未申请', specLabel: '暂无云端开发机' });
          return;
        }
        const stateMap: Record<string, string> = {
          ready: '运行中',
          stopped: '已休眠 · 可自动唤醒',
          starting: '启动中',
          provisioning: '分配中',
        };
        const memGiB = mine.MemoryBytes ? Math.round(mine.MemoryBytes / 2 ** 30) : 0;
        const volGiB = mine.VolumeBytes ? Math.round(mine.VolumeBytes / 2 ** 30) : 0;
        setCloudSummary({
          loaded: true,
          hasInstance: true,
          stateLabel: stateMap[mine.State || ''] || mine.State || '待核对',
          specLabel: `${mine.CPU || 0} vCPU · ${memGiB} GiB 内存 · ${volGiB} GiB 磁盘`,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setCloudSummary({ loaded: true, hasInstance: false, stateLabel: '未检测到实例', specLabel: '可点击申请或直接连接' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSession, mounted, executionMode]);

  if (authLoading) {
    return <PraxisLoadingScreen />;
  }

  if (activeSession && executionMode === 'local') {
    return (
      <LocalDevWorkbench
        controlUrl={activeSession.url}
        session={activeSession.session}
        isDesktop={isDesktop}
        onSwitchToCloud={() => {
          localStorage.setItem(EXECUTION_MODE_KEY, 'cloud');
          setExecutionMode('cloud');
          void bootWithSession(activeSession.url, activeSession.session);
        }}
        onLogout={() => {
          setActiveSession(null);
          setExecutionMode(null);
          setMounted(null);
        }}
      />
    );
  }

  if (activeSession && !mounted && isDesktop && executionMode === null) {
    return (
      <div style={{ maxWidth: 520, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>选择开发环境</h1>
        <p style={{ color: '#64748b', fontSize: 13, marginBottom: 20 }}>
          可随时切换。本机开发直接连接本机 Praxis Code 与已安装的 Codex CLI，不依赖云端开发机。
        </p>
        <div style={{ display: 'grid', gap: 12 }}>
          <button
            type="button"
            style={{ padding: 16, textAlign: 'left', borderRadius: 10, border: '1px solid #cbd5e1', cursor: 'pointer' }}
            onClick={() => {
              localStorage.setItem(EXECUTION_MODE_KEY, 'local');
              setExecutionMode('local');
            }}
          >
            <strong>本机开发</strong>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              使用当前电脑项目目录、本机 Praxis Code 与已安装的 Codex CLI（无需 Docker / 云端节点）
            </div>
          </button>
          <div style={{ padding: 16, textAlign: 'left', borderRadius: 10, border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>云端开发</strong>
              <span style={{ fontSize: 12, color: '#2563eb' }}>{cloudSummary.stateLabel}</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {cloudSummary.specLabel || '连接企业机器资源池分配的专属云端开发机与托管工作区'}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                type="button"
                disabled={submitting}
                style={{ padding: '6px 12px', borderRadius: 6, cursor: 'pointer' }}
                onClick={() => {
                  setSubmitting(true);
                  setCloudSummary(prev => ({
                    ...prev,
                    stateLabel: prev.hasInstance ? '正在唤醒云端开发机...' : '正在连接...',
                  }));
                  localStorage.setItem(EXECUTION_MODE_KEY, 'cloud');
                  setExecutionMode('cloud');
                  void bootWithSession(activeSession.url, activeSession.session).finally(() =>
                    setSubmitting(false),
                  );
                }}
              >
                {submitting
                  ? '正在唤醒并连接...'
                  : cloudSummary.hasInstance
                    ? '继续开发（自动唤醒）'
                    : '连接云端开发机'}
              </button>
              {cloudSummary.loaded && !cloudSummary.hasInstance && (
                <a
                  href={`${activeSession.url.replace(/\/$/, '')}/#work/environments`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ padding: '6px 12px', fontSize: 13 }}
                >
                  申请云端开发机
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!mounted) {
    const sameOrigin = isSameOriginWebMode(controlUrl);
    return (
      <PraxisLoginScreen
        sameOrigin={sameOrigin}
        retryRestore={retryRestore}
        onReturnToLogin={retrySession || retryRestore ? () => {
          setRetryRestore(false);
          setRetrySession(null);
          setError(null);
        } : undefined}
        controlUrl={controlUrl}
        onControlUrlChange={setControlUrl}
        account={account}
        onAccountChange={setAccount}
        password={password}
        onPasswordChange={setPassword}
        code={code}
        onCodeChange={setCode}
        challenge={challenge}
        reconnecting={reconnecting}
        submitting={submitting}
        error={error}
        onSubmit={e => void handleLoginSubmit(e)}
      />
    );
  }

  return <mounted.View mounted={mounted} isDesktop={isDesktop}
    isMacDesktop={isMacDesktop} isWindowsDesktop={isWindowsDesktop} />;
}

createRoot(document.getElementById('root')!).render(<PraxisZCodeBootstrap />);
