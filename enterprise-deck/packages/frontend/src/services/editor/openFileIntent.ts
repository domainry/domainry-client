import { type WorkspaceServices, workspaceContainerRegistry } from '../WorkspaceContainerRegistry';
import type { EditorTarget } from '../../models/workbenchNavigation';
import { openUrlInPreview } from '../../components/MobileHtmlPreview/openUrlInPreview';
/**
 * openFileIntent - Single entry point for "open this file in the proper editor pane".
 *
 * Callers declare which workspace the file belongs to (including the synthetic
 * `manager-standalone` workspace used by the Manager window's standalone editor).
 * This helper centralizes:
 *   1. System-handled files (pdf/office handed to OS via shell open) — opt-in.
 *   2. Driving the Workbench detail route so the correct DetailPane mounts.
 *   3. Acquiring (or waiting for) the matching `WorkspaceServices.editorService`.
 *   4. Dispatching to the right editor open method based on file kind.
 *
 * Callers must NOT also push detail routes on their own — that responsibility
 * is owned by the current product shell's navigation delegate.
 */

import { STANDALONE_WORKSPACE_ID } from '@/components/FileEditor/workspace/standaloneEditorIds';
import { appController } from '../../models/AppController';
import { URI } from '../../platform/common/uri';
import { joinPathSegments } from '../../utils/filePath';
import {
  isAudioFilePath,
  isCsvFilePath,
  isDocxFilePath,
  isImageFilePath,
  isPresentationPreviewFilePath,
  isSystemOpenableFilePath,
  isVideoFilePath,
  isXlsxFilePath,
} from '../../utils/FileTypeUtils';
import { workspaceKey, type ProjectSourceKind } from '../../models/projectSource';

import type { MarkdownSourceContext } from './markdownSourceContext';

export type OpenFileWorkspaceId = string | typeof STANDALONE_WORKSPACE_ID;

export interface OpenFileIntent {
  /**
   * Which workspace this file belongs to. Use STANDALONE_WORKSPACE_ID
   * (`'manager-standalone'`) for the Manager-only standalone editor.
   */
  workspaceId: OpenFileWorkspaceId;
  /** Source-qualified key used only for the workspace services registry. */
  servicesKey?: string;
  /**
   * projectId used to populate the detail route payload. For
   * `manager-standalone` callers, leaving this undefined is fine — the
   * standalone pane uses synthetic project parameters.
   */
  projectId?: number;
  projectSource?: ProjectSourceKind;
  /**
   * Either an absolute path or a path relative to the chosen workspace.
   * The path string is passed through to the editor service unchanged.
   */
  filePath: string;
  lineNumber?: number;
  lineNumberEnd?: number;
  /** Controls the project file tree when this open mounts the Files detail view. */
  fileTreeVisible?: boolean;
  /**
   * If provided and the path is relative, used to compute an absolute path
   * for system-open handlers (pdf/docx/etc.). Optional.
   */
  workspacePath?: string;
  /**
   * When true, route system-handled files (pdf/office) to OS shell open.
   * Defaults to true to preserve existing behavior.
   */
  delegateSystemOpen?: boolean;
  /**
   * Source context for Markdown opened inside the synthetic standalone editor.
   * This keeps rendering in the standalone pane while reading from the actual
   * Local / Cloud / SSH project transport.
   */
  markdownSourceContext?: MarkdownSourceContext;
}

const SERVICES_WAIT_TIMEOUT_MS = 3000;

async function resolveServices(
  servicesKey: string,
): Promise<WorkspaceServices | undefined> {
  const existing = workspaceContainerRegistry.get(servicesKey);
  if (existing) return existing;
  const services = await Promise.race([
    workspaceContainerRegistry.waitForServices(servicesKey),
    new Promise<undefined>(resolve =>
      setTimeout(() => resolve(undefined), SERVICES_WAIT_TIMEOUT_MS),
    ),
  ]);
  return services;
}

function resolveEditorTarget(intent: OpenFileIntent): EditorTarget {
  if (intent.workspaceId === STANDALONE_WORKSPACE_ID) return { kind: 'standalone' };
  if (intent.projectId === undefined) throw new Error('File target requires a project');
  const project = intent.projectSource
    ? appController.getProjectByRef({ source: intent.projectSource, projectId: intent.projectId })
    : appController.getProject(intent.projectId);
  if (!project?.findWorkspaceById(intent.workspaceId)) throw new Error('File workspace is unavailable');
  return { kind: 'workspace', ref: { ...project.ref, workspaceId: intent.workspaceId } };
}

async function dispatchByFileKind(
  editorService: WorkspaceServices['editorService'],
  filePath: string,
  lineNumber?: number,
  lineNumberEnd?: number,
  markdownSourceContext?: OpenFileIntent['markdownSourceContext'],
): Promise<void> {
  if (isImageFilePath(filePath)) {
    await editorService.openImage(filePath, 'default', { pinned: false });
    return;
  }
  if (filePath.endsWith('.pdf')) {
    await editorService.openPdf(filePath, 'default', { pinned: false });
    return;
  }
  if (isDocxFilePath(filePath)) {
    await editorService.openOffice(filePath, 'docx', 'default', { pinned: false });
    return;
  }
  if (isXlsxFilePath(filePath)) {
    await editorService.openOffice(filePath, 'xlsx', 'default', { pinned: false });
    return;
  }
  if (isPresentationPreviewFilePath(filePath)) {
    await editorService.openOffice(filePath, 'pptx', 'default', { pinned: false });
    return;
  }
  if (isCsvFilePath(filePath)) {
    await editorService.openCsv(filePath, 'default', { pinned: false });
    return;
  }
  if (/\.mdx?$/i.test(filePath) && markdownSourceContext) {
    await editorService.openMarkdownPreview(
      { filePath, sourceContext: markdownSourceContext },
      'default',
      { pinned: false },
    );
    return;
  }
  await editorService.openFile(filePath, 'default', {
    pinned: false,
    lineNumber,
    lineNumberEnd,
  });
}

export function normalizeFileUri(input: string): string {
  if (!input.startsWith('file://')) return input;
  // RFC 8089: `file://localhost/path` is equivalent to `file:///path`.
  // Strip the literal `localhost` authority before parsing so the URI parser
  // doesn't mistake it for a UNC server / Unix path segment.
  const normalized = input.replace(/^file:\/\/localhost\//i, 'file:///');
  try {
    // URI.parse + fsPath correctly handles all platform-specific edge cases:
    //  - `file:///Users/.../x.csv`     -> `/Users/.../x.csv`
    //  - `file:///C:/Users/a/b.txt`    -> `C:/Users/a/b.txt` (Windows drive)
    //  - `file://server/share/a.txt`   -> `//server/share/a.txt` (UNC)
    //  - percent-encoded segments are decoded
    const fsPath = URI.parse(normalized).fsPath;
    if (fsPath) return fsPath;
  } catch {
    // fall through to raw input
  }
  return input;
}

export async function openFileIntent(intent: OpenFileIntent): Promise<void> {
  const { lineNumber, lineNumberEnd, workspacePath, delegateSystemOpen = true } = intent;
  const target = resolveEditorTarget(intent);
  const servicesKey = target.kind === 'standalone' ? STANDALONE_WORKSPACE_ID : workspaceKey(target.ref);
  if (intent.servicesKey && intent.servicesKey !== servicesKey) {
    throw new Error('Editor service key does not match the file target');
  }

  // Normalize `file://` URIs so downstream editor services receive a real
  // filesystem path. Without this, clicks on `file:///Users/.../x.csv`
  // links in chat markdown propagate the scheme prefix and silently fail.
  const filePath = normalizeFileUri(intent.filePath);

  // 1. Hand off to OS shell for files that aren't editable in-app.
  //    Presentations supported by the in-app preview must be dispatched before
  //    falling back to the operating system.
  if (
    delegateSystemOpen &&
    !isPresentationPreviewFilePath(filePath) &&
    isSystemOpenableFilePath(filePath)
  ) {
    const fullPath = workspacePath ? joinPathSegments(workspacePath, filePath) : filePath;
    await openUrlInPreview({
      url: URI.file(fullPath).toString(),
      projectRef: target.kind === 'workspace' ? target.ref : undefined,
      preferSystemOpen: true,
    });
    return;
  }

  // 2. Make sure the right detail pane is mounted before we try to look up
  //    its services — for `manager-standalone` the provider is always
  //    mounted at Workbench root, but for task / project workspaces the
  //    services container is created lazily when the pane mounts.
  if (!appController.router) throw new Error('Workbench navigation is not ready');
  const isCurrent = appController.router.openEditor({ presentation: 'project', target, fileTreeVisible: intent.fileTreeVisible });
  if (!isCurrent()) return;

  // 3. Resolve services (with bounded wait) and dispatch.
  const services = await resolveServices(servicesKey);
  if (!isCurrent()) return;
  if (!services?.editorService) return;
  if (isVideoFilePath(filePath) || isAudioFilePath(filePath)) {
    const fullPath = workspacePath ? joinPathSegments(workspacePath, filePath) : filePath;
    await openUrlInPreview({
      url: URI.file(fullPath).toString(),
      projectRef: target.kind === 'workspace' ? target.ref : undefined,
    });
    return;
  }

  await dispatchByFileKind(
    services.editorService,
    filePath,
    lineNumber,
    lineNumberEnd,
    intent.markdownSourceContext,
  );
}
