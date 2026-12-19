import {
  KNOWLEDGE_GUEST_TO_HOST_CHANNEL,
  KNOWLEDGE_HOST_PROTOCOL_VERSION,
  KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
  type KnowledgeAddSelectionResult,
  type KnowledgeGuestToHostMessage,
  type KnowledgeHostLocale,
  type KnowledgeHostPreferences,
  type KnowledgeHostToGuestMessage,
  type KnowledgeSelectionReference,
  parseKnowledgeGuestToHostMessage,
} from '@verdent/shared';
import { isSupportedLocale } from '../../../../services/i18n/locales';
import type { MainRoute, MainRouteOf } from '../../types';

export const KNOWLEDGE_ENTERPRISE_PARTITION = 'persist:verdent-enterprise';
export const KNOWLEDGE_WEB_PREFERENCES =
  'contextIsolation=yes,nodeIntegration=no,nativeWindowOpen=no';

interface KnowledgeSelectionNavigationModel {
  openMain(
    kind: 'manager-session',
    payload: Omit<MainRouteOf<'manager-session'>, 'kind'>,
  ): void;
  openMain(kind: 'new-task', payload: Omit<MainRouteOf<'new-task'>, 'kind'>): void;
  openProjectTaskRoute(payload: Omit<MainRouteOf<'project-task'>, 'kind'>): boolean;
}

const KNOWLEDGE_SELECTION_ORIGIN_KINDS = new Set([
  'manager-session',
  'project-task',
  'new-task',
]);

export function resolveKnowledgeSelectionOriginRoute(
  activeRoute: MainRoute,
  previousRoute: MainRoute | null,
): MainRoute | null {
  if (KNOWLEDGE_SELECTION_ORIGIN_KINDS.has(activeRoute.kind)) return activeRoute;
  if (previousRoute && KNOWLEDGE_SELECTION_ORIGIN_KINDS.has(previousRoute.kind)) {
    return previousRoute;
  }
  return null;
}

export function shouldWaitForKnowledgeChatboxBinding(
  originRoute: { kind: string } | null,
  hasMountedChatbox: boolean,
): boolean {
  return !(
    originRoute &&
    KNOWLEDGE_SELECTION_ORIGIN_KINDS.has(originRoute.kind) &&
    hasMountedChatbox
  );
}

export function canInsertKnowledgeSelectionInPlace(
  activeRoute: { kind: string },
  hasMountedChatbox: boolean,
): boolean {
  return KNOWLEDGE_SELECTION_ORIGIN_KINDS.has(activeRoute.kind) && hasMountedChatbox;
}

export function navigateToKnowledgeSelectionTarget(
  model: KnowledgeSelectionNavigationModel,
  originRoute: MainRoute | null,
  hasMountedChatbox: boolean,
): { waitForNewBinding: boolean } {
  if (originRoute?.kind === 'project-task') {
    const opened = model.openProjectTaskRoute({
      projectId: originRoute.projectId,
      projectSource: originRoute.projectSource,
      taskId: originRoute.taskId,
      workspaceId: originRoute.workspaceId,
      pendingMessage: originRoute.pendingMessage,
      pendingImagesCount: originRoute.pendingImagesCount,
    });
    if (!opened) {
      model.openMain('new-task', {
        projectId: originRoute.projectId,
        projectSource: originRoute.projectSource,
        workspaceId: originRoute.workspaceId,
      });
    }
  } else if (originRoute?.kind === 'manager-session') {
    model.openMain('manager-session', {
      id: originRoute.id,
      messageId: originRoute.messageId,
      channelId: originRoute.channelId,
    });
  } else if (originRoute?.kind === 'new-task') {
    model.openMain('new-task', {
      projectId: originRoute.projectId,
      projectSource: originRoute.projectSource,
      workspaceId: originRoute.workspaceId,
    });
  } else {
    model.openMain('new-task', {});
  }

  return {
    waitForNewBinding: shouldWaitForKnowledgeChatboxBinding(
      originRoute,
      hasMountedChatbox,
    ),
  };
}

export function insertKnowledgeSelectionOnce(
  handledRequests: Map<string, Promise<boolean>>,
  requestId: string,
  reference: KnowledgeSelectionReference,
  insert: (reference: KnowledgeSelectionReference) => Promise<boolean>,
): Promise<boolean> {
  const handled = handledRequests.get(requestId);
  if (handled) return handled;
  const insertion = insert(reference);
  handledRequests.set(requestId, insertion);
  return insertion;
}

export function buildKnowledgeHostPreferences(
  theme: 'light' | 'dark',
  locale: string,
): KnowledgeHostPreferences {
  const resolvedLocale: KnowledgeHostLocale = isSupportedLocale(locale) ? locale : 'en';
  return {
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    theme,
    locale: resolvedLocale,
    direction: resolvedLocale === 'ar' ? 'rtl' : 'ltr',
  };
}

export function buildKnowledgePreferencesMessage(
  preferences: KnowledgeHostPreferences,
): KnowledgeHostToGuestMessage {
  return {
    channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    type: 'preferences',
    preferences,
  };
}

type KnowledgePreferencesWebview = Pick<Electron.WebviewTag, 'isLoading' | 'send'>;

export function sendKnowledgePreferencesToReadyWebview(
  webview: KnowledgePreferencesWebview,
  preferences: KnowledgeHostPreferences,
): boolean {
  try {
    if (webview.isLoading()) return false;
    webview.send(
      KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
      buildKnowledgePreferencesMessage(preferences),
    );
    return true;
  } catch {
    // Electron throws until the webview is attached and has emitted dom-ready.
    // The dom-ready/did-stop-loading listeners will replay the same preferences.
    return false;
  }
}

export function buildKnowledgeSelectionResultMessage(
  result: KnowledgeAddSelectionResult,
): KnowledgeHostToGuestMessage {
  return {
    channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    type: 'add-selection-result',
    result,
  };
}

export function resolveKnowledgeEmbedUrl(origin: string, deepLink?: string): string {
  const base = new URL(origin);
  let target = new URL('/', base);
  if (deepLink) {
    try {
      const candidate = new URL(deepLink);
      if (candidate.origin === base.origin) target = candidate;
    } catch {
      // Invalid or stale deep links fall back to the Knowledge home page.
    }
  }
  target.searchParams.set('embed', 'deck');
  return target.toString();
}

export function resolveKnowledgeReadEmbedUrl(origin: string, deepLink: string): string {
  const url = new URL(resolveKnowledgeEmbedUrl(origin, deepLink));
  url.searchParams.set('knowledge_mode', 'read');
  url.searchParams.set('deck_surface', 'reader');
  return url.href;
}

export function readKnowledgeGuestWebviewMessage(
  event: Pick<Electron.IpcMessageEvent, 'args' | 'channel' | 'currentTarget'>,
  expectedWebview: EventTarget,
): KnowledgeGuestToHostMessage | null {
  if (
    event.currentTarget !== expectedWebview ||
    event.channel !== KNOWLEDGE_GUEST_TO_HOST_CHANNEL ||
    event.args.length !== 1
  ) {
    return null;
  }
  return parseKnowledgeGuestToHostMessage(event.args[0]);
}

