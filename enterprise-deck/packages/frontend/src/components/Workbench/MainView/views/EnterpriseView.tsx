import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Spinner } from '@verdent/design';
import { Button } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';

import { enterpriseIdentityModel } from '../../../../models/EnterpriseIdentityModel';
import { MainRouteHeader } from '../../../common/MainRouteHeader';
import { EnterpriseSection } from '../../../SettingsPage/EnterpriseSection';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';
import { enterpriseLandingPath } from './enterpriseLandingPath';

const ENTERPRISE_PARTITION = 'persist:verdent-enterprise';
const ENTERPRISE_WEB_PREFERENCES =
  'contextIsolation=yes,nodeIntegration=no,nativeWindowOpen=no';
const ENTERPRISE_CONSOLE_LOAD_TIMEOUT_MS = 15_000;

function supportsElectronWebview(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as Window & { electronAPI?: unknown }).electronAPI)
  );
}

function openExternalConsoleUrl(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export const EnterpriseView: MainRouteView<'enterprise'> = observer(function EnterpriseView({
  model,
}) {
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const [consoleReady, setConsoleReady] = useState(false);
  const [consoleError, setConsoleError] = useState('');
  const [consoleRevision, setConsoleRevision] = useState(0);
  const state = enterpriseIdentityModel.state;

  useEffect(() => {
    void enterpriseIdentityModel
      .load({ force: true, refreshSignedOut: true })
      .catch(() => undefined);
  }, []);

  const signedIn = enterpriseIdentityModel.signedIn;
  const hasWebview = supportsElectronWebview();
  const consoleUrl = (() => {
    if (!signedIn || !state?.origin) return null;
    if (!hasWebview) {
      return new URL('/#overview', state.origin).toString();
    }
    const url = new URL(enterpriseLandingPath(state.permissions), state.origin);
    url.searchParams.set('embed', 'deck');
    return url.toString();
  })();

  useEffect(() => {
    if (!consoleUrl || !hasWebview) {
      setConsoleReady(false);
      setConsoleError('');
      return;
    }
    const webview = webviewRef.current;
    if (!webview) return;

    setConsoleReady(false);
    setConsoleError('');
    let timeout = 0;
    const handleReady = () => {
      window.clearTimeout(timeout);
      setConsoleReady(true);
      setConsoleError('');
    };
    const handleFailure = (event: Electron.DidFailLoadEvent) => {
      if (!event.isMainFrame || event.errorCode === -3) return;
      window.clearTimeout(timeout);
      setConsoleReady(false);
      setConsoleError(t`Unable to load the Enterprise console.`);
    };
    timeout = window.setTimeout(() => {
      setConsoleError(t`The Enterprise console did not finish loading.`);
    }, ENTERPRISE_CONSOLE_LOAD_TIMEOUT_MS);

    webview.addEventListener('dom-ready', handleReady);
    webview.addEventListener('did-finish-load', handleReady);
    webview.addEventListener('did-fail-load', handleFailure);
    return () => {
      window.clearTimeout(timeout);
      webview.removeEventListener('dom-ready', handleReady);
      webview.removeEventListener('did-finish-load', handleReady);
      webview.removeEventListener('did-fail-load', handleFailure);
    };
  }, [consoleRevision, consoleUrl]);

  return (
    <>
      <MainTitleBar model={model} />
      {consoleUrl && hasWebview ? (
        <div className='relative min-h-0 flex-1 overflow-hidden rounded-tl-[12px] bg-white'>
          <webview
            key={`${consoleUrl}:${consoleRevision}`}
            ref={webviewRef}
            src={consoleUrl}
            partition={ENTERPRISE_PARTITION}
            webpreferences={ENTERPRISE_WEB_PREFERENCES}
            className='absolute inset-0 size-full'
            style={{ clipPath: 'inset(0 round 12px 0 0 0)' }}
          />
          {!consoleReady ? (
            <div className='absolute inset-0 z-10 flex items-center justify-center bg-white px-6'>
              {consoleError ? (
                <div className='flex max-w-[460px] flex-col items-center gap-3 text-center'>
                  <p className='text-[13px] text-status-error-error-v2'>{consoleError}</p>
                  <Button
                    size='sm'
                    variant='secondary'
                    onPress={() => setConsoleRevision(revision => revision + 1)}
                  >
                    <Trans>Retry</Trans>
                  </Button>
                </div>
              ) : (
                <div className='flex items-center gap-2 text-[13px] text-black-clear-55-v2'>
                  <Spinner size='sm' />
                  <Trans>Loading Enterprise console…</Trans>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : consoleUrl && state?.origin ? (
        <div className='min-h-0 flex-1 overflow-y-auto rounded-tl-[12px] px-6 pb-8 pt-4'>
          <div className='mx-auto flex w-full max-w-[752px] flex-col gap-6'>
            <MainRouteHeader
              title={<Trans>Enterprise</Trans>}
              description={t`已登录企业账号，点击下方入口在安全独立浏览器窗口打开企业控制台。`}
            />
            <div className='flex flex-col gap-4 rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white p-5 dark:bg-black-clear-4-v2'>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <div className='flex flex-col gap-1'>
                  <div className='text-[14px] font-semibold text-black-clear-85-v2'>
                    {t`企业管理控制台`}
                  </div>
                  <div className='text-[12px] text-black-clear-55-v2'>
                    {state.origin}
                  </div>
                </div>
                <Button
                  size='sm'
                  variant='brand'
                  onPress={() => openExternalConsoleUrl(consoleUrl)}
                >
                  {t`在浏览器中打开企业控制台`}
                </Button>
              </div>
              <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
                {[
                  { label: '工作区与环境', hash: '/#workspaces' },
                  { label: '模型与路由', hash: '/#model-routes' },
                  { label: '角色与权限', hash: '/#roles' },
                  { label: '成员与组织', hash: '/#members' },
                ].map(item => (
                  <Button
                    key={item.hash}
                    size='sm'
                    variant='secondary'
                    onPress={() => openExternalConsoleUrl(new URL(item.hash, state.origin!).toString())}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
            <EnterpriseSection />
          </div>
        </div>
      ) : (
        <div className='min-h-0 flex-1 overflow-y-auto rounded-tl-[12px] px-6 pb-8 pt-2'>
          <div className='mx-auto flex w-full max-w-[752px] flex-col gap-6'>
            <MainRouteHeader
              title={<Trans>Enterprise</Trans>}
              description={<Trans>Enterprise connection</Trans>}
            />
            {!state && !enterpriseIdentityModel.error ? (
              <div className='flex min-h-48 items-center justify-center'>
                <Spinner size='sm' />
              </div>
            ) : (
              <>
                {enterpriseIdentityModel.error ? (
                  <div
                    role='alert'
                    className='rounded-[10px] border border-status-error-error-clear-20-v2 bg-status-error-error-clear-6-v2 px-4 py-3 text-[13px] leading-5 text-status-error-error-v2'
                  >
                    {enterpriseIdentityModel.error}
                  </div>
                ) : null}
                <EnterpriseSection />
                {state?.origin ? (
                  <div className='flex justify-end gap-2'>
                    <Button
                      size='sm'
                      variant='secondary'
                      isDisabled={enterpriseIdentityModel.busy}
                      onPress={() => {
                        void enterpriseIdentityModel.refresh().catch(() => undefined);
                      }}
                    >
                      <Trans>Refresh</Trans>
                    </Button>
                    <Button
                      size='sm'
                      variant='brand'
                      isDisabled={enterpriseIdentityModel.busy}
                      onPress={() => {
                        void enterpriseIdentityModel.login().catch(() => undefined);
                      }}
                    >
                      {t`Sign in to Enterprise`}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
});
