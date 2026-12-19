import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Input } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { type CSSProperties, useEffect, useState } from 'react';

import { enterpriseIdentityModel } from '../models/EnterpriseIdentityModel';
import { isWindows } from '../utils/platform';
import { Logo } from './HomePage/Logo';
import { WindowsControls } from './TabBar/WindowsControls';

declare global {
  interface Window {
    praxisSignIn: (
      input:
        | { origin: string; account: string; password: string }
        | { origin: string; verificationCode: string },
    ) => Promise<{ challenge?: string }>;
  }
}

export const EnterpriseLoginPage = observer(function EnterpriseLoginPage() {
  const state = enterpriseIdentityModel.state;
  const [origin, setOrigin] = useState(state?.origin ?? '');
  const [editingOrigin, setEditingOrigin] = useState(!state?.origin);
  const [error, setError] = useState<string | null>(null);

  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const busy = submitting || enterpriseIdentityModel.busy;

  useEffect(() => {
    if (!editingOrigin && state?.origin) setOrigin(state.origin);
  }, [editingOrigin, state?.origin]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t`Enterprise request failed`);
    }
  };

  const saveOrigin = async () => {
    const nextOrigin = origin.trim();
    if (!nextOrigin) {
      setError(t`Enter the Verdent Enterprise address.`);
      return;
    }
    await run(async () => {
      await enterpriseIdentityModel.configure({ origin: nextOrigin });
      setEditingOrigin(false);
    });
  };

  const visibleError = error ?? enterpriseIdentityModel.error ?? state?.error;

  return (
    <div className='flex h-full min-h-0 w-full flex-col bg-background-deck-nav-background-v2'>
      <div
        className='flex h-11 shrink-0 items-center justify-end px-2'
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        {isWindows() ? <WindowsControls /> : null}
      </div>

      <main className='flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-11'>
        <section className='m-auto flex w-full max-w-[400px] shrink-0 flex-col items-center rounded-[16px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-8 py-9 shadow-[0_12px_40px_rgba(13,13,13,0.08)]'>
          <Logo />
          <h1 className='mb-0 mt-6 text-center text-[20px] font-semibold leading-7 text-black-clear-100-v2'>
            登录 Verdent Deck
          </h1>
          <p className='mb-0 mt-2 text-center text-[13px] leading-5 text-black-clear-55-v2'>
            使用 Praxis 企业账号登录
          </p>

          {visibleError ? (
            <div
              role='alert'
              className='mt-5 w-full rounded-[8px] border border-status-error-error-clear-20-v2 bg-status-error-error-clear-6-v2 px-3 py-2 text-[12px] leading-[18px] text-status-error-error-v2'
            >
              {visibleError}
            </div>
          ) : null}

          {editingOrigin ? (
            <div className='mt-6 flex w-full flex-col gap-4'>
              <Input
                label={t`Enterprise address`}
                aria-label={t`Verdent Enterprise address`}
                placeholder='https://enterprise.example.com'
                value={origin}
                onValueChange={value => {
                  setOrigin(value);
                  setError(null);
                }}
                isDisabled={enterpriseIdentityModel.busy}
                isInvalid={Boolean(error)}
                onKeyDown={event => {
                  if (event.key === 'Enter') void saveOrigin();
                }}
              />
              <div className='flex w-full gap-2'>
                {state?.origin ? (
                  <Button
                    className='flex-1'
                    size={36}
                    variant='secondary'
                    isDisabled={enterpriseIdentityModel.busy}
                    onPress={() => {
                      setOrigin(state.origin ?? '');
                      setError(null);
                      setEditingOrigin(false);
                    }}
                  >
                    <Trans>Cancel</Trans>
                  </Button>
                ) : null}
                <Button
                  className='flex-1'
                  size={36}
                  variant='brand'
                  isDisabled={enterpriseIdentityModel.busy || !origin.trim()}
                  onPress={() => void saveOrigin()}
                >
                  <Trans>Save</Trans>
                </Button>
              </div>
            </div>
          ) : (
            <form
              className='mt-6 flex w-full flex-col gap-4'
              onSubmit={event => {
                event.preventDefault();
                if (busy || !state?.origin) return;
                const target = state.origin;
                setSubmitting(true);
                void run(async () => {
                  const result = await window.praxisSignIn(
                    challenge
                      ? {
                          origin: target,
                          verificationCode: verificationCode.trim(),
                        }
                      : { origin: target, account: account.trim(), password },
                  );
                  setPassword('');
                  if (result.challenge) {
                    setChallenge(result.challenge);
                    setVerificationCode('');
                    return;
                  }
                  await enterpriseIdentityModel.load({ force: true });
                }).finally(() => setSubmitting(false));
              }}
            >
              {challenge ? (
                <Input
                  key='otp'
                  label={challenge}
                  placeholder='请输入验证码'
                  aria-label='验证码'
                  autoComplete='one-time-code'
                  value={verificationCode}
                  onValueChange={setVerificationCode}
                  isDisabled={busy}
                  autoFocus
                />
              ) : (
                <>
                  <Input
                    label='账号或邮箱'
                    placeholder='请输入账号或邮箱'
                    aria-label='账号或邮箱'
                    autoComplete='username'
                    value={account}
                    onValueChange={setAccount}
                    isDisabled={busy}
                    autoFocus
                  />
                  <Input
                    label='密码'
                    placeholder='请输入密码'
                    aria-label='密码'
                    type='password'
                    autoComplete='current-password'
                    value={password}
                    onValueChange={setPassword}
                    isDisabled={busy}
                  />
                </>
              )}
              <Button
                type='submit'
                className='w-full'
                size={36}
                variant='brand'
                isDisabled={
                  busy || (challenge ? !verificationCode.trim() : !account.trim() || !password)
                }
                isLoading={busy}
              >
                {challenge ? '验证' : <Trans>Sign in</Trans>}
              </Button>
              {challenge ? (
                <button
                  type='button'
                  disabled={busy}
                  onClick={() => {
                    setChallenge('');
                    setVerificationCode('');
                    setError(null);
                  }}
                >
                  返回登录
                </button>
              ) : (
                <div className='flex min-w-0 items-center justify-between gap-3 text-[12px] text-black-clear-55-v2'>
                  <span className='min-w-0 truncate' title={state?.origin}>
                    {state?.origin}
                  </span>
                  <button
                    type='button'
                    className='shrink-0 hover:text-black-clear-100-v2'
                    disabled={busy}
                    onClick={() => {
                      setPassword('');
                      setError(null);
                      setEditingOrigin(true);
                    }}
                  >
                    <Trans>Change</Trans>
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      </main>
    </div>
  );
});
