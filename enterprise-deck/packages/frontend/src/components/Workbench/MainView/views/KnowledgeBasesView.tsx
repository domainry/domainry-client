import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { enterpriseIdentityModel } from '../../../../models/EnterpriseIdentityModel';
import { ipcService } from '../../../../services/IPCService';
import { EnterpriseSection } from '../../../SettingsPage/EnterpriseSection';
import { useTheme } from '../../../ThemeContext';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';
import {
  KNOWLEDGE_ENTERPRISE_PARTITION,
  KNOWLEDGE_WEB_PREFERENCES,
  resolveKnowledgeEmbedUrl,
} from './knowledgeHostBridge';
import { useKnowledgeWebviewBridge } from './useKnowledgeWebviewBridge';

export const KnowledgeBasesView: MainRouteView<'knowledge-bases'> = observer(
  function KnowledgeBasesView({ route, model }) {
    const { i18n } = useLingui();
    const { theme } = useTheme();
    const [knowledgeReady, setKnowledgeReady] = useState(false);
    const [knowledgeError, setKnowledgeError] = useState('');
    const [prepareRevision, setPrepareRevision] = useState(0);
    const state = enterpriseIdentityModel.state;

    useEffect(() => {
      void enterpriseIdentityModel
        .load({ force: true, refreshSignedOut: true })
        .catch(() => undefined);
    }, []);

    useEffect(() => {
      if (!enterpriseIdentityModel.signedIn || !state?.knowledgeOrigin) {
        setKnowledgeReady(false);
        setKnowledgeError('');
        return;
      }
      let active = true;
      setKnowledgeReady(false);
      setKnowledgeError('');
      void ipcService.enterpriseKnowledge
        .prepare()
        .then(() => {
          if (active) setKnowledgeReady(true);
        })
        .catch(cause => {
          if (active) {
            setKnowledgeError(
              cause instanceof Error ? cause.message : t`Unable to open Verdent Knowledge`,
            );
          }
        });
      return () => {
        active = false;
      };
    }, [state?.knowledgeOrigin, enterpriseIdentityModel.signedIn, prepareRevision]);

    const hasElectronWebview =
      typeof window !== 'undefined' &&
      Boolean((window as Window & { electronAPI?: unknown }).electronAPI);
    const signedIn = enterpriseIdentityModel.signedIn;
    const knowledgeURL =
      knowledgeReady && signedIn && state?.knowledgeOrigin
        ? resolveKnowledgeEmbedUrl(state.knowledgeOrigin, route.deepLink)
        : null;
    const preparingKnowledge =
      signedIn && state?.knowledgeOrigin && !knowledgeURL;

    const webviewRef = useKnowledgeWebviewBridge({
      knowledgeURL,
      locale: i18n.locale,
      model,
      theme,
    });

    // Keep the stateful guest WebContents stable while host preferences change.
    const knowledgeWebview = useMemo(
      () =>
        knowledgeURL ? (
          <webview
            ref={webviewRef}
            src={knowledgeURL}
            preload={window.verdentEnv?.knowledgeGuestPreloadUrl}
            partition={KNOWLEDGE_ENTERPRISE_PARTITION}
            webpreferences={KNOWLEDGE_WEB_PREFERENCES}
            className='absolute inset-0 size-full'
            style={{ clipPath: 'inset(0 round 12px 0 0 0)' }}
          />
        ) : null,
      [knowledgeURL],
    );

    return (
      <>
        <MainTitleBar model={model} hideDetailControls />
        {knowledgeURL && hasElectronWebview ? (
          <div className='relative min-h-0 flex-1 overflow-hidden rounded-tl-[12px] bg-white'>
            {knowledgeWebview}
          </div>
        ) : knowledgeURL ? (
          <div className='min-h-0 flex-1 overflow-y-auto rounded-tl-[12px] px-6 pb-8 pt-4'>
            <div className='mx-auto flex w-full max-w-[752px] flex-col gap-5'>
              <div>
                <h1 className='text-[14px] font-semibold text-black-clear-85-v2'>
                  <Trans>Verdent Knowledge</Trans>
                </h1>
                <p className='mt-1 text-[13px] text-black-clear-55-v2'>
                  {t`已登录企业账号，可在安全独立浏览器窗口打开企业知识库。`}
                </p>
              </div>
              <div className='flex items-center justify-between rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white p-5 dark:bg-black-clear-4-v2'>
                <div className='text-[13px] text-black-clear-65-v2'>{state?.knowledgeOrigin}</div>
                <Button
                  size='sm'
                  variant='brand'
                  onPress={() => window.open(knowledgeURL, '_blank', 'noopener,noreferrer')}
                >
                  {t`打开知识库`}
                </Button>
              </div>
            </div>
          </div>
        ) : preparingKnowledge ? (
          <div className='flex min-h-0 flex-1 items-center justify-center rounded-tl-[12px] px-6'>
            <div className='flex max-w-[520px] flex-col items-center gap-3 text-center'>
              <h1 className='text-[14px] font-semibold text-black-clear-85-v2'>
                <Trans>Verdent Knowledge</Trans>
              </h1>
              <p
                className={
                  knowledgeError
                    ? 'text-[13px] text-status-error-error-v2'
                    : 'text-[13px] text-black-clear-55-v2'
                }
              >
                {knowledgeError || t`Authorizing Knowledge with your Enterprise account…`}
              </p>
              {knowledgeError ? (
                <Button
                  size='sm'
                  variant='secondary'
                  onPress={() => setPrepareRevision(revision => revision + 1)}
                >
                  <Trans>Retry</Trans>
                </Button>
              ) : null}
            </div>
          </div>
        ) : signedIn ? (
          <div className='min-h-0 flex-1 overflow-y-auto rounded-tl-[12px] px-6 pb-8 pt-4'>
            <div className='mx-auto flex w-full max-w-[752px] flex-col gap-5'>
              <div>
                <h1 className='text-[14px] font-semibold text-black-clear-85-v2'>
                  <Trans>Verdent Knowledge</Trans>
                </h1>
                <p className='mt-1 text-[13px] text-black-clear-55-v2'>
                  {t`已使用当前企业账号登录。当前企业服务端尚未配置独立知识库服务地址，请联系管理员配置后启用。`}
                </p>
              </div>
              <EnterpriseSection />
            </div>
          </div>
        ) : (
          <div className='min-h-0 flex-1 overflow-y-auto rounded-tl-[12px] px-6 pb-8 pt-4'>
            <div className='mx-auto flex w-full max-w-[752px] flex-col gap-5'>
              <div>
                <h1 className='text-[14px] font-semibold text-black-clear-85-v2'>
                  <Trans>Verdent Knowledge</Trans>
                </h1>
                <p className='mt-1 text-[13px] text-black-clear-55-v2'>
                  {state?.origin
                    ? t`Sign in to Enterprise to open Knowledge with single sign-on.`
                    : t`Configure the Enterprise address first.`}
                </p>
              </div>
              <EnterpriseSection />
              {state?.origin ? (
                <div className='flex justify-end'>
                  <Button
                    size='sm'
                    variant='brand'
                    isDisabled={enterpriseIdentityModel.busy}
                    onPress={() => {
                      void enterpriseIdentityModel.login().catch(() => undefined);
                    }}
                  >
                    <Trans>Sign in to Enterprise</Trans>
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </>
    );
  },
);
