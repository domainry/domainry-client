import * as React from 'react';
import { Check, Copy, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { isDesktopShell } from '../console_auth.js';
import type { CodingAgentAuthSnapshot, GooseAcpRuntime } from './praxisAcpRuntime.js';

interface PraxisCodexAuthModalProps {
  runtime: GooseAcpRuntime;
}

async function desktopInvoke<T>(command: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

function extractDeviceCode(message?: string | null): string | null {
  if (!message) return null;
  const match = message.match(/\b([A-Z0-9]{4,5}-[A-Z0-9]{4,5})\b/);
  return match?.[1] ?? null;
}

export function PraxisCodexAuthModal({ runtime }: PraxisCodexAuthModalProps) {
  const [snapshot, setSnapshot] = React.useState<CodingAgentAuthSnapshot | null>(() =>
    runtime.getCodingAgentAuth(),
  );
  const [callbackInput, setCallbackInput] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [copiedUrl, setCopiedUrl] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const attempt = React.useRef<string | null>(null);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [waiting, setWaiting] = React.useState(false);
  const cancelListener = React.useCallback(() => {
    const attemptId = attempt.current;
    attempt.current = null;
    if (attemptId) void desktopInvoke('desktop_codex_oauth_cancel', { attemptId }).catch(() => {});
  }, []);

  React.useEffect(() => runtime.onCodingAgentAuthChanged(setSnapshot), [runtime]);
  React.useEffect(() => {
    setWaiting(false);
    setBusy(false);
    setStatusError(null);
    setCallbackInput('');
    window.addEventListener('pagehide', cancelListener);
    return () => {
      window.removeEventListener('pagehide', cancelListener);
      cancelListener();
    };
  }, [snapshot?.workspaceId, snapshot?.auth.challenge?.challengeId, cancelListener]);
  React.useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, [snapshot]);

  if (!snapshot) return null;

  const { workspaceId, workspaceName, auth } = snapshot;
  const challenge = auth.challenge;
  const isFailed = auth.state === 'failed';
  const isAwaiting = auth.state === 'awaiting_user' && Boolean(challenge);
  const isAuthenticating = auth.state === 'authenticating';
  const isDeviceCode = auth.method === 'chat-gpt-device-code';
  const deviceCode = isDeviceCode ? extractDeviceCode(challenge?.message) : null;

  if (!isFailed && !isAwaiting && !isAuthenticating) {
    return null;
  }

  const handleOpenUrl = async () => {
    if (!challenge?.url) return;
    setStatusError(null);
    if (!isDesktopShell() || isDeviceCode) {
      window.open(challenge.url, '_blank', 'noopener,noreferrer');
      return;
    }
    const attemptId = crypto.randomUUID();
    attempt.current = attemptId;
    setWaiting(true);
    try {
      const rawQuery = await desktopInvoke<string>('desktop_codex_oauth_start', {
        authorizationUrl: challenge.url, attemptId,
      });
      if (attempt.current !== attemptId) return;
      attempt.current = null;
      try {
        const html = await runtime.submitCodingAgentOAuthCallback(workspaceId, rawQuery);
        await desktopInvoke('desktop_codex_oauth_complete', { attemptId, html, success: true });
      } catch (error) {
        await desktopInvoke('desktop_codex_oauth_complete', {
          attemptId, html: '授权未完成，请返回 Praxis Code 重试。', success: false,
        }).catch(() => {});
        throw error;
      }
    } catch (err) {
      if (attempt.current && attempt.current !== attemptId) return;
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      if (attempt.current === attemptId) attempt.current = null;
      if (!attempt.current) setWaiting(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!challenge?.url) return;
    try {
      await navigator.clipboard.writeText(challenge.url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setStatusError("复制失败，请检查剪贴板权限。");
    }
  };

  const handleCopyDeviceCode = async () => {
    if (!deviceCode) return;
    try {
      await navigator.clipboard.writeText(deviceCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setStatusError("复制失败，请检查剪贴板权限。");
    }
  };

  const handleCallbackSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!callbackInput.trim()) return;
    setBusy(true);
    setStatusError(null);
    try {
      await runtime.submitCodingAgentOAuthCallback(workspaceId, callbackInput);
      setCallbackInput('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptChallenge = async () => {
    if (!challenge) return;
    setBusy(true);
    setStatusError(null);
    try {
      await runtime.resolveCodingAgentChallenge(workspaceId, challenge.challengeId, 'accept');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (busy) return;
    cancelListener();
    setWaiting(false);
    if (challenge) {
      setBusy(true);
      try {
        await runtime.resolveCodingAgentChallenge(workspaceId, challenge.challengeId, 'cancel');
      } catch {
        setStatusError('未能确认取消登录，请重试。');
      } finally {
        setBusy(false);
      }
      return;
    }
    runtime.dismissCodingAgentAuth();
  };

  const handleSwitchMethod = async (target: 'chat-gpt' | 'chat-gpt-device-code') => {
    setBusy(true);
    setStatusError(null);
    cancelListener();
    setWaiting(false);
    try {
      await runtime.switchCodingAgentAuthMethod(workspaceId, target);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const manualCallback = !isDesktopShell() && !isDeviceCode;
  const error = statusError || (isFailed && 'Codex 未确认授权。请返回当前对话，重新发送消息以连接。');
  return (
    <dialog ref={dialog} className="praxis-codex" aria-labelledby="codex-title"
      onCancel={event => { event.preventDefault(); void handleCancel(); }}>
      <button type="button" className="praxis-icon" disabled={busy} onClick={() => void handleCancel()} aria-label="取消登录">
        <X size={18} />
      </button>
      <h2 id="codex-title">{isDeviceCode ? '使用设备码连接 Codex' : '连接 Codex'}</h2>
      <p>已登录 Praxis Code。工作区「{workspaceName}」需要单独授权才能使用 Codex。</p>
      <main>
        {error ? (
          <div role="alert" className="praxis-auth-error"><ShieldAlert size={16} />{error}</div>
        ) : (waiting || isAuthenticating) ? (
          <div className="praxis-wait" role="status">
            <span className="praxis-auth-spinner" aria-hidden="true" />
            {isAuthenticating ? '正在验证授权…' : '请在浏览器中完成授权，完成后自动返回。'}
          </div>
        ) : null}
        {isFailed ? (
          <button type="button" className="praxis-auth-submit" disabled={busy} onClick={() => void handleCancel()}>
            返回当前对话
          </button>
        ) : (
          <>
            {deviceCode && (
              <div className="praxis-device">
                <code data-testid="codex-device-code">{deviceCode}</code>
                <button type="button" className="praxis-link" onClick={() => void handleCopyDeviceCode()}>
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}{copiedCode ? '已复制' : '复制设备码'}
                </button>
              </div>
            )}
            {challenge?.url && (
              <button type="button" className="praxis-auth-submit" disabled={busy || waiting}
                onClick={() => void handleOpenUrl()}>
                <ExternalLink size={15} />
                {waiting ? '等待浏览器授权' : isDeviceCode ? '打开验证页并输入设备码' : '在浏览器中授权'}
              </button>
            )}
            {isDeviceCode && isAwaiting && (
              <button type="button" className="praxis-link" disabled={busy} onClick={() => void handleAcceptChallenge()}>
                我已完成验证
              </button>
            )}
            {manualCallback && isAwaiting && (
              <form onSubmit={handleCallbackSubmit}>
                <label className="praxis-auth-field">授权后，粘贴浏览器地址栏中的完整回调链接
                  <input className="praxis-auth-input" value={callbackInput} autoComplete="off"
                    onChange={e => setCallbackInput(e.target.value)} required />
                </label>
                <button className="praxis-auth-submit" disabled={busy || !callbackInput.trim()}>完成授权</button>
              </form>
            )}
          </>
        )}
        <footer>
          <button type="button" className="praxis-link" disabled={busy}
            onClick={() => void handleSwitchMethod(isDeviceCode ? 'chat-gpt' : 'chat-gpt-device-code')}>
            {isDeviceCode ? '切换到浏览器授权后重新发送' : '切换到设备码后重新发送'}
          </button>
          {challenge?.url && (waiting || isDeviceCode || manualCallback) && (
            <button type="button" className="praxis-link" onClick={() => void handleCopyUrl()}>
              {copiedUrl ? '已复制' : '复制授权链接'}
            </button>
          )}
        </footer>
      </main>
    </dialog>
  );
}
