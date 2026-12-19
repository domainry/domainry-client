import { KNOWLEDGE_HOST_PROTOCOL_VERSION, KNOWLEDGE_HOST_TO_GUEST_CHANNEL } from '@verdent/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAddToChat } from '../../../AddToChat';
import type { WorkbenchModel } from '../../WorkbenchModel';
import {
  buildKnowledgeHostPreferences,
  buildKnowledgePreferencesMessage,
  buildKnowledgeSelectionResultMessage,
  canInsertKnowledgeSelectionInPlace,
  insertKnowledgeSelectionOnce,
  navigateToKnowledgeSelectionTarget,
  readKnowledgeGuestWebviewMessage,
  resolveKnowledgeSelectionOriginRoute,
  sendKnowledgePreferencesToReadyWebview,
} from './knowledgeHostBridge';

interface UseKnowledgeWebviewBridgeOptions {
  knowledgeURL: string | null;
  locale: string;
  model: WorkbenchModel;
  theme: Parameters<typeof buildKnowledgeHostPreferences>[0];
}

export function useKnowledgeWebviewBridge({
  knowledgeURL,
  locale,
  model,
  theme,
}: UseKnowledgeWebviewBridgeOptions) {
  const addToChat = useAddToChat();
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const handledRequestResultsRef = useRef(new Map<string, Promise<boolean>>());
  const [webviewReady, setWebviewReady] = useState(false);
  const preferences = useMemo(
    () => buildKnowledgeHostPreferences(theme, locale),
    [locale, theme],
  );
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const sendHostMessage = useCallback((message: unknown) => {
    const webview = webviewRef.current;
    if (!webview || webview.isLoading()) return false;
    webview.send(KNOWLEDGE_HOST_TO_GUEST_CHANNEL, message);
    return true;
  }, []);

  const handleAddSelection = useCallback(
    async (event: Electron.IpcMessageEvent) => {
      const webview = webviewRef.current;
      if (!webview) return;
      const message = readKnowledgeGuestWebviewMessage(event, webview);
      if (!message) return;

      const { requestId, reference } = message.request;
      const inserted = await insertKnowledgeSelectionOnce(
        handledRequestResultsRef.current,
        requestId,
        reference,
        selectionReference => {
          const bindingRevision = addToChat.getMainBindingRevision();
          const hasMountedChatbox = addToChat.hasChatbox();
          const originRoute = resolveKnowledgeSelectionOriginRoute(
            model.activeMainRoute,
            model.previousMainRoute,
          );
          let waitForNewBinding = false;
          if (
            !canInsertKnowledgeSelectionInPlace(model.activeMainRoute, hasMountedChatbox)
          ) {
            ({ waitForNewBinding } = navigateToKnowledgeSelectionTarget(
              model,
              originRoute,
              hasMountedChatbox,
            ));
            model.openDetail('extension-knowledge', {
              deepLink: selectionReference.deepLink,
              title: selectionReference.title,
            });
          }
          return addToChat.insertKnowledgeMentionWhenReady(selectionReference, {
            ...(waitForNewBinding ? { afterBindingRevision: bindingRevision } : {}),
          });
        },
      );
      sendHostMessage(
        buildKnowledgeSelectionResultMessage({
          version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
          requestId,
          ok: inserted,
        }),
      );
    },
    [addToChat, model, sendHostMessage],
  );

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !knowledgeURL) return;
    const handleReady = () => {
      if (sendKnowledgePreferencesToReadyWebview(webview, preferencesRef.current)) {
        setWebviewReady(true);
      }
    };
    const handleStartLoading = () => setWebviewReady(false);
    const handleConsoleMessage = (event: Electron.ConsoleMessageEvent) => {
      if (event.message.startsWith('[verdent-knowledge-host]')) console.info(event.message);
    };
    const handleWillNavigate = (event: Electron.WillNavigateEvent) => {
      try {
        if (new URL(event.url).origin !== new URL(knowledgeURL).origin) event.preventDefault();
      } catch {
        event.preventDefault();
      }
    };
    webview.addEventListener('dom-ready', handleReady);
    webview.addEventListener('did-start-loading', handleStartLoading);
    webview.addEventListener('did-stop-loading', handleReady);
    webview.addEventListener('console-message', handleConsoleMessage);
    webview.addEventListener('ipc-message', handleAddSelection);
    webview.addEventListener('will-navigate', handleWillNavigate);
    handleReady();
    return () => {
      webview.removeEventListener('dom-ready', handleReady);
      webview.removeEventListener('did-start-loading', handleStartLoading);
      webview.removeEventListener('did-stop-loading', handleReady);
      webview.removeEventListener('console-message', handleConsoleMessage);
      webview.removeEventListener('ipc-message', handleAddSelection);
      webview.removeEventListener('will-navigate', handleWillNavigate);
    };
  }, [handleAddSelection, knowledgeURL]);

  useEffect(() => {
    if (!webviewReady) return;
    sendHostMessage(buildKnowledgePreferencesMessage(preferences));
  }, [preferences, sendHostMessage, webviewReady]);

  return webviewRef;
}
