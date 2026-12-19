import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';

import { enterpriseIdentityModel } from '../../../../../models/EnterpriseIdentityModel';
import { ipcService } from '../../../../../services/IPCService';
import { useTheme } from '../../../../ThemeContext';
import {
  KNOWLEDGE_ENTERPRISE_PARTITION,
  KNOWLEDGE_WEB_PREFERENCES,
  resolveKnowledgeReadEmbedUrl,
} from '../../../MainView/views/knowledgeHostBridge';
import { useKnowledgeWebviewBridge } from '../../../MainView/views/useKnowledgeWebviewBridge';
import type { DetailRouteView } from '../../../types';

export const ExtensionKnowledgeView: DetailRouteView<'extension-knowledge'> = observer(
  function ExtensionKnowledgeView({ route, model }) {
    const { i18n } = useLingui();
    const { theme } = useTheme();
    const [ready, setReady] = useState(false);
    const [error, setError] = useState('');
    const state = enterpriseIdentityModel.state;

    useEffect(() => {
      void enterpriseIdentityModel.load({ refreshSignedOut: true }).catch(() => undefined);
    }, []);

    useEffect(() => {
      if (!enterpriseIdentityModel.signedIn || !state?.knowledgeOrigin) {
        setReady(false);
        return;
      }
      let active = true;
      setReady(false);
      setError('');
      void ipcService.enterpriseKnowledge
        .prepare()
        .then(() => {
          if (active) setReady(true);
        })
        .catch(cause => {
          if (active) {
            setError(cause instanceof Error ? cause.message : 'Unable to open Verdent Knowledge');
          }
        });
      return () => {
        active = false;
      };
    }, [state?.knowledgeOrigin, enterpriseIdentityModel.signedIn]);

    const knowledgeURL = useMemo(
      () =>
        ready && state?.knowledgeOrigin
          ? resolveKnowledgeReadEmbedUrl(state.knowledgeOrigin, route.deepLink)
          : null,
      [ready, route.deepLink, state?.knowledgeOrigin],
    );
    const webviewRef = useKnowledgeWebviewBridge({
      knowledgeURL,
      locale: i18n.locale,
      model,
      theme,
    });

    if (error) {
      return (
        <div className='flex size-full items-center justify-center bg-white px-6 text-center text-[13px] text-red-600'>
          {error}
        </div>
      );
    }
    if (!knowledgeURL) {
      return (
        <div className='flex size-full items-center justify-center bg-white text-[13px] text-black-clear-45-v2'>
          <Trans>Preparing Verdent Knowledge…</Trans>
        </div>
      );
    }

    return (
      <div className='relative size-full overflow-hidden bg-white'>
        <webview
          ref={webviewRef}
          key={knowledgeURL}
          src={knowledgeURL}
          title={route.title}
          preload={window.verdentEnv?.knowledgeGuestPreloadUrl}
          partition={KNOWLEDGE_ENTERPRISE_PARTITION}
          webpreferences={KNOWLEDGE_WEB_PREFERENCES}
          className='absolute inset-0 size-full'
        />
      </div>
    );
  },
);
