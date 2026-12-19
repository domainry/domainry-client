import { requiresWorkspaceLogin, workspaceRetryDelay, workspaceStartupMessage } from './zcode/workspaceTarget.js';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import '@zcode/ui/styles.css';
import './zcode/tauri-overrides.css';
import {
  IdentityChallengeRequired,
  controlFetch,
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
import { LocalCodeRuntime } from './zcode/localCodeRuntime.js';
type ExecutionMode = 'local' | 'cloud';

const CONTROL_URL_KEY = 'domainry:control-url';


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
  const [retrySession, setRetrySession] = React.useState<{ url: string; session: IdentitySession; attempts: number; local: boolean; delay?: number } | null>(null);

  const bootWithSession = React.useCallback(
    async (targetUrl: string, session: IdentitySession, attempts = 0, local = false) => {
      const runtime = local ? new LocalCodeRuntime(targetUrl, session) : new GooseAcpRuntime(targetUrl, session);
      try {
        const [workbench] = await Promise.all([loadWorkbench(), runtime.bootstrap()]);
        setRetrySession(null);
        setMounted(workbench.mount(runtime, () => {
          runtime.close();
          setMounted(null);
          setActiveSession(null);
          setExecutionMode(null);
        }));
      } catch (err) {
        runtime.close();
        const delay = workspaceRetryDelay(err, attempts);
        setRetrySession(requiresWorkspaceLogin(err) ? null : { url: targetUrl, session, attempts, local, delay });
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
      void bootWithSession(retrySession.url, retrySession.session, retrySession.attempts + 1, retrySession.local)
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
        await bootWithSession(retrySession.url, retrySession.session, 0, retrySession.local);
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
      setExecutionMode(null);
      setActiveSession({ url: targetUrl, session });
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
    const {url, session} = activeSession;
    void (async () => {
      if (isDesktop) {
        const token = await session.controlToken();
        const res = await controlFetch(url.replace(/\/$/, '') + '/api/code/v1/execution-placement', {
          headers: { authorization: 'Bearer ' + token },
        });
        if (!res.ok) throw new Error('无法读取企业工作区配置，请重试（' + res.status + '）');
        const policy = await res.json();
        if (cancelled) return;
        if (policy.mode === 'local' && policy.allowLocal && !policy.hasCloudRuntime) {
          setExecutionMode('local');
          await bootWithSession(url, session, 0, true);
          return;
        }
        if (policy.mode !== 'cloud') throw new Error(policy.reason || '当前账号没有可用的工作区');
      }
      if (cancelled) return;
      setExecutionMode('cloud');
      await bootWithSession(url, session);
    })().catch(err => {
      if (cancelled) return;
      setActiveSession(null);
      setRetryRestore(true);
      setError(String(err instanceof Error ? err.message : err));
    });
    return () => { cancelled = true; };
  }, [activeSession, mounted, executionMode, bootWithSession]);

  if (authLoading) {
    return <PraxisLoadingScreen />;
  }

  if (activeSession && !mounted && !error) return <PraxisLoadingScreen />;

  if (!mounted) {
    const sameOrigin = isSameOriginWebMode(controlUrl);
    return (
      <PraxisLoginScreen
        sameOrigin={sameOrigin}
        retryRestore={retryRestore}
        onReturnToLogin={retrySession || retryRestore ? () => {
          setRetryRestore(false);
          setActiveSession(null);
          setExecutionMode(null);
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
