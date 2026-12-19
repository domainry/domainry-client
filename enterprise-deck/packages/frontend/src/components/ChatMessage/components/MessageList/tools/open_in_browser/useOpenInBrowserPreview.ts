import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { useCallback, useMemo } from 'react';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { telemetry } from '@/utils/telemetry';
import { useChatTurnItem } from '../../../../context/ChatTurnItemContenxt';
import { useChatMessageContext } from '../../../../hooks/useChatMessageContext';

export type OpenInBrowserToolCall = AgentWorkingTreeToolCallMessage<
  'open_in_browser' | 'web_open_in_browser'
>;

type PreviewRoute = { path: string; label: string };

interface PreviewOpenResult {
  url?: string;
  title?: string;
  routes?: PreviewRoute[];
}

function normalizeRoutes(value: unknown): PreviewRoute[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const routes = value.filter(
    (route): route is PreviewRoute =>
      route != null &&
      typeof route === 'object' &&
      typeof (route as Record<string, unknown>).path === 'string' &&
      typeof (route as Record<string, unknown>).label === 'string',
  );
  return routes.length > 0 ? routes : undefined;
}

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'file:'
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function parsePreviewOpenResult(value: string | undefined): PreviewOpenResult {
  if (!value) return {};

  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed == null || typeof parsed !== 'object') return {};
    const record = parsed as Record<string, unknown>;
    const url = typeof record.url === 'string' ? normalizeUrl(record.url) : null;
    const title = typeof record.title === 'string' ? record.title : undefined;
    const routes = normalizeRoutes(record.routes);
    return {
      ...(url ? { url } : {}),
      ...(title ? { title } : {}),
      ...(routes ? { routes } : {}),
    };
  } catch {
    return {};
  }
}

export function useOpenInBrowserPreview(tool: OpenInBrowserToolCall) {
  const { managerSession, openUrlPreview, project, session } = useChatMessageContext();
  const sessionId = session?.id;
  const turn = useChatTurnItem();
  const rawUrl = tool.toolInput?.url ?? '';
  const title = tool.toolInput?.title;
  const url = normalizeUrl(rawUrl);
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const inputRoutes =
    tool.toolInput && 'routes' in tool.toolInput ? tool.toolInput.routes : undefined;
  const result = useMemo(() => parsePreviewOpenResult(tool.toolResult), [tool.toolResult]);
  const routes = result.routes ?? normalizeRoutes(inputRoutes);
  const resolvedUrl = result.url ?? url;
  const resolvedTitle = result.title ?? title;
  const notificationProjectRef =
    turn.userMessage?.notification?.type === 'task'
      ? turn.userMessage.notification.projectRef
      : undefined;
  const managerSelectedRef = managerSession?.embeddedSessionPane.selectedSessionRef;
  const cloudPreviewProject = useMemo(() => {

    return undefined;
  }, [
    managerSelectedRef?.projectId,
    managerSelectedRef?.source,
    notificationProjectRef,
    project.id,
    project.sourceKind,
  ]);
  const opensAfterCompletion =
    tool.toolName === 'web_open_in_browser' ||
    routes !== undefined ||
    cloudPreviewProject !== undefined;
  const previewProject = useMemo(() => {
    if (opensAfterCompletion) return cloudPreviewProject;
    return {
      ref: { source: project.sourceKind, projectId: project.id },
      origin: 'message-project' as const,
    };
  }, [
    cloudPreviewProject,
    opensAfterCompletion,
    project.id,
    project.sourceKind,
  ]);
  const projectRef = previewProject?.ref;
  const openPreview = useCallback(
    (targetUrl: string) => {
      const opener = openUrlPreview ?? openUrlInPreview;
      console.info(
        `[browser-preview-trace] phase=tool.open name=${tool.toolName} inputUrl=${url ?? '-'} resultUrl=${result.url ?? '-'} openUrl=${targetUrl} project=${projectRef ? `${projectRef.source}:${projectRef.projectId}` : '-'} projectSource=${previewProject?.origin ?? '-'} routes=${routes?.map(route => route.path).join(',') ?? '-'}`,
      );
      if (tool.toolName === 'open_in_browser') {
        telemetry.info('open_in_browser_preview_dispatch', {
          phase: 'preview_dispatch',
          tool_call_id: tool.id,
          session_id: sessionId,
          manager_session_id: managerSession?.session?.id,
          project_id: projectRef?.projectId,
          project_source: projectRef?.source,
          project_origin: previewProject?.origin,
          url: targetUrl,
          has_custom_opener: openUrlPreview !== undefined,
        });
      }
      opener({ url: targetUrl, title: resolvedTitle, routes, projectRef });
    },
    [
      managerSession?.session?.id,
      openUrlPreview,
      previewProject?.origin,
      projectRef,
      resolvedTitle,
      result.url,
      routes,
      sessionId,
      tool.id,
      tool.toolName,
      url,
    ],
  );

  return {
    rawUrl,
    title,
    url,
    resolvedUrl,
    isLoading,
    isError,
    opensAfterCompletion,
    openPreview,
  };
}
