import { parseArtifactFileReferencesFromVisibleText } from '@verdent/shared/functions';

import type { ProjectSourceKind } from '../../models/projectSource';
import { URI } from '../../platform/common/uri';
import {
  isSubPath,
  resolveWorkspacePathReference,
} from '../../utils/filePath';

export type ProjectPreviewRoute = { path: string; label: string };
export type ProjectPreviewToolName = 'open_in_browser' | 'web_open_in_browser';

export interface ProjectPreviewTarget {
  url: string;
  title?: string;
  routes?: ProjectPreviewRoute[];
  workspacePath?: string;
}

export type ProjectPreviewCandidate =
  | {
      kind: 'url';
      target: OpenInBrowserPreviewTarget;
    }
  | {
      kind: 'file';
      filePath: string;
    };

export interface WorkspaceProjectPreviewCandidate {
  candidate: ProjectPreviewCandidate;
  producedAt: number;
  workspacePath: string;
}

export interface OpenInBrowserPreviewTarget extends ProjectPreviewTarget {
  previewToolName: ProjectPreviewToolName;
  projectSource: ProjectSourceKind;
}

export interface ProjectPreviewWorkingTreeMessage {
  type?: string;
  textType?: string;
  text?: string;
  toolName?: string;
  toolStatus?: string;
  toolInput?: unknown;
  toolResult?: unknown;
}

const OPEN_IN_BROWSER_TOOL_NAMES = new Set([
  'open_in_browser',
  'web_open_in_browser',
]);

function isOpenInBrowserToolName(
  toolName: string | undefined,
): toolName is ProjectPreviewToolName {
  return toolName !== undefined && OPEN_IN_BROWSER_TOOL_NAMES.has(toolName);
}

function normalizePreviewUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'file:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function resolveWorkspacePreviewTarget(
  target: ProjectPreviewTarget,
  workspacePath: string,
): ProjectPreviewTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(target.url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'file:') return target;
  const filePath = URI.parse(parsed.toString()).fsPath;
  return filePath && isSubPath(filePath, workspacePath)
    ? { ...target, workspacePath }
    : null;
}

function getObjectRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object') return null;
  return value as Record<string, unknown>;
}

function parseToolResultRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'string') return getObjectRecord(value);
  try {
    return getObjectRecord(JSON.parse(value));
  } catch {
    return null;
  }
}

function normalizePreviewRoutes(rawRoutes: unknown): ProjectPreviewRoute[] | undefined {
  if (!Array.isArray(rawRoutes)) return undefined;
  const routes = rawRoutes.flatMap(route => {
    const record = getObjectRecord(route);
    if (!record) return [];
    const path = typeof record.path === 'string' ? record.path.trim() : '';
    const label = typeof record.label === 'string' ? record.label.trim() : '';
    return path && label ? [{ path, label }] : [];
  });
  return routes.length > 0 ? routes : undefined;
}

export function extractOpenInBrowserPreview(
  messages: readonly ProjectPreviewWorkingTreeMessage[],
  projectSource: ProjectSourceKind = 'local',
): OpenInBrowserPreviewTarget | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (
      message?.type !== 'toolCall' ||
      !isOpenInBrowserToolName(message.toolName) ||
      message.toolStatus !== 'success'
    ) {
      continue;
    }
    const input = getObjectRecord(message.toolInput);
    const result = parseToolResultRecord(message.toolResult);
    const url = normalizePreviewUrl(result?.url ?? input?.url);
    if (!url) continue;
    const rawTitle = result?.title ?? input?.title;
    const title =
      typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : undefined;
    const routes = normalizePreviewRoutes(result?.routes ?? input?.routes);
    return {
      url,
      ...(title ? { title } : {}),
      ...(routes ? { routes } : {}),
      previewToolName: message.toolName,
      projectSource,
    };
  }
  return null;
}

export function getVisiblePreviewText(
  messages: readonly ProjectPreviewWorkingTreeMessage[],
): string {
  let lastToolCallIndex = -1;
  for (let index = 0; index < messages.length; index++) {
    if (messages[index]?.type === 'toolCall') lastToolCallIndex = index;
  }
  return messages
    .slice(lastToolCallIndex + 1)
    .filter(message => message.type === 'view' && message.textType === 'text' && message.text)
    .map(message => message.text ?? '')
    .join('\n')
    .replace(/<summary>\s*```json[\s\S]*?```\s*<\/summary>\s*$/i, '')
    .trim();
}

export function extractProjectPreviewCandidate(
  messages: readonly ProjectPreviewWorkingTreeMessage[],
  projectSource: ProjectSourceKind = 'local',
): ProjectPreviewCandidate | null {
  const browserPreview = extractOpenInBrowserPreview(messages, projectSource);
  if (browserPreview) {
    return {
      kind: 'url',
      target: browserPreview,
    };
  }

  const previewPath = parseArtifactFileReferencesFromVisibleText(
    getVisiblePreviewText(messages),
  ).find(({ path }) => /\.html?$/i.test(path))?.path;
  return previewPath
    ? {
        kind: 'file',
        filePath: previewPath,
      }
    : null;
}

export function resolveProjectPreviewCandidate(
  candidate: ProjectPreviewCandidate,
  workspacePath: string,
): ProjectPreviewTarget | null {
  if (candidate.kind === 'url') {
    return resolveWorkspacePreviewTarget(candidate.target, workspacePath);
  }
  return createWorkspaceHtmlPreviewTarget(workspacePath, candidate.filePath);
}

export function resolveLatestProjectPreview(
  candidates: readonly WorkspaceProjectPreviewCandidate[],
): ProjectPreviewTarget | null {
  let latest: { preview: ProjectPreviewTarget; producedAt: number } | null = null;
  for (const { candidate, producedAt, workspacePath } of candidates) {
    const preview = resolveProjectPreviewCandidate(candidate, workspacePath);
    if (preview && (!latest || producedAt > latest.producedAt)) {
      latest = { preview, producedAt };
    }
  }
  return latest?.preview ?? null;
}

export function createWorkspaceHtmlPreviewTarget(
  workspacePath: string,
  filePath: string,
): ProjectPreviewTarget | null {
  const resolvedPath = resolveWorkspacePathReference(workspacePath, filePath);
  const target = resolvedPath ? createHtmlProjectPreviewTarget(resolvedPath) : null;
  return target ? { ...target, workspacePath } : null;
}

function createHtmlProjectPreviewTarget(
  filePath: string,
): ProjectPreviewTarget | null {
  if (!/\.html?$/i.test(filePath)) return null;
  return {
    url: URI.file(filePath).toString(),
    title: filePath.split('/').filter(Boolean).pop() ?? filePath,
  };
}
