import { PraxisLogo } from '../PraxisLogo.js';
import * as React from 'react';
import { ArrowLeft, ChevronDown, Server, Eye, EyeOff, Moon, ShieldAlert, Sun } from 'lucide-react';
import type { IdentityProviderChallenge } from '../console_auth.js';
import './login.css';

export interface PraxisLoginScreenProps {
  enterprise?: boolean;
  sameOrigin: boolean;
  retryRestore?: boolean;
  onReturnToLogin?: () => void;
  controlUrl: string;
  onControlUrlChange: (value: string) => void;
  account: string;
  onAccountChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  code: string;
  onCodeChange: (value: string) => void;
  challenge: IdentityProviderChallenge | null;
  reconnecting: boolean;
  submitting: boolean;
  error: string | null;
  onSubmit: (event: React.FormEvent) => void;
}

function applyTheme(dark: boolean): void {
  localStorage.setItem('zcode-theme', dark ? 'zai-dark' : 'zai-light');
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('theme-zai-dark', dark);
  document.documentElement.classList.toggle('theme-zai-light', !dark);
}

export function PraxisLoadingScreen() {
  return (
    <div className="praxis-auth-shell">
      <div className="praxis-auth-loading-pill">
        <span className="praxis-auth-spinner" aria-hidden="true" />
        <span>正在连接 Praxis Code 工作台…</span>
      </div>
    </div>
  );
}

export function PraxisLoginScreen({
  enterprise,
  sameOrigin,
  retryRestore,
  onReturnToLogin,
  controlUrl,
  onControlUrlChange,
  account,
  onAccountChange,
  password,
  onPasswordChange,
  code,
  onCodeChange,
  challenge,
  reconnecting,
  submitting,
  error,
  onSubmit,
}: PraxisLoginScreenProps) {
  const [dark, setDark] = React.useState(() =>
    document.documentElement.classList.contains('dark'),
  );
  const [showPassword, setShowPassword] = React.useState(false);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    applyTheme(next);
  };

  return (
    <div className="praxis-auth-shell">
      <div className="praxis-auth-topbar">
        <div>
          {sameOrigin && (
            <a href="/" className="praxis-auth-back-link">
              <ArrowLeft size={14} />
              <span>返回企业控制台</span>
            </a>
          )}
        </div>
        <button
          type="button"
          className="praxis-icon"
          onClick={toggleTheme}
          aria-label="切换深浅主题"
        >
          {dark ? <Sun size={14} /> : <Moon size={14} />}

        </button>
      </div>

      <div className="praxis-auth-card">
        <div className="praxis-auth-brand">
          <div className="praxis-auth-logo">
            {enterprise ? <img src="./verdent-logo.svg" alt="Verdent" /> : <PraxisLogo />}
          </div>
          <h1 className="praxis-auth-title">
            {onReturnToLogin ? '连接工作台' : challenge ? '完成身份验证' : enterprise ? '登录 Verdent Enterprise' : '登录 Praxis Code'}
          </h1>
          <p className="praxis-auth-subtitle">
            {retryRestore ? '重新尝试恢复登录状态' : onReturnToLogin ? '企业账号已验证' : challenge
              ? `已向 ${challenge.masked_destination || challenge.provider} 发送安全验证码`
              : '使用企业账号进入工作台'}
          </p>
        </div>

        <form onSubmit={onSubmit} className="praxis-auth-form">
          {onReturnToLogin ? null : challenge ? (
            <div className="praxis-auth-field">
              <label htmlFor="praxis-mfa-code" className="praxis-auth-label">
                安全验证码
              </label>
              <input
                disabled={submitting}
                id="praxis-mfa-code"
                value={code}
                onChange={e => onCodeChange(e.target.value)}
                placeholder="000000"
                className="praxis-auth-input praxis-auth-input--code"
                autoComplete="one-time-code"
                autoFocus
                required
              />
            </div>
          ) : (
            <>
              <div className="praxis-auth-field">
                <label htmlFor="praxis-account" className="praxis-auth-label">
                  账号或邮箱
                </label>
                <input
                  disabled={submitting}
                  id="praxis-account"
                  value={account}
                  onChange={e => onAccountChange(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="username"
                  className="praxis-auth-input"
                  autoFocus
                  required
                />
              </div>

              <div className="praxis-auth-field">
                <label htmlFor="praxis-password" className="praxis-auth-label">
                  密码
                </label>
                <div className="praxis-auth-input-wrap">
                  <input
                    disabled={submitting}
                    id="praxis-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => onPasswordChange(e.target.value)}
                    placeholder="输入密码"
                    autoComplete="current-password"
                    className="praxis-auth-input praxis-auth-input--with-icon"
                    required
                  />
                  <button
                    type="button"
                    className="praxis-icon"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

            </>
          )}

        {error && (
          <div role="alert" className="praxis-auth-error">
            <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

          <button type="submit" disabled={submitting} className="praxis-auth-submit">
            {submitting && <span className="praxis-auth-spinner" aria-hidden="true" />}
            <span aria-live="polite">{reconnecting ? '正在重连本机控制台…' : onReturnToLogin ? (submitting ? '正在连接…' : '重新连接') : submitting ? '正在登录…' : challenge ? '验证并进入工作台' : '登录'}</span>
          </button>
          {onReturnToLogin && (
            <button type="button" className="praxis-auth-back-link" disabled={submitting} onClick={onReturnToLogin}>
              <ArrowLeft size={14} /> 返回登录
            </button>
          )}
          {!enterprise && !onReturnToLogin && !sameOrigin && !challenge && (
            <details className="praxis-server">
              <summary title="修改企业控制台地址">
                <Server size={13} />
                <span>{controlUrl || '设置企业控制台地址'}</span>
                <ChevronDown size={14} />
              </summary>
              <input
                disabled={submitting}
                aria-label="企业控制台地址"
                type="url"
                value={controlUrl}
                onChange={e => onControlUrlChange(e.target.value)}
                placeholder="https://console.company.com"
                className="praxis-auth-input"
                required
              />
            </details>
          )}
        </form>
      </div>
    </div>
  );
}
