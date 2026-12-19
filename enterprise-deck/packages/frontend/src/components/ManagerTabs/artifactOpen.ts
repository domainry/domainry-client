import { appViewModel } from '@/components/AppViewModel';
import { STANDALONE_WORKSPACE_ID } from '@/components/FileEditor/workspace/standaloneEditorIds';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { ipcService } from '@/services/IPCService';
import { openFileIntent } from '@/services/editor/openFileIntent';

import { t } from '@lingui/core/macro';

import type { ArtifactPathReference } from './artifactUtils';
import {
  createArtifactFileUrl,
  getArtifactFileExt,
  resolveArtifactFilePath,
  resolveArtifactSourceWorkspace,
} from './artifactUtils';

export interface OpenArtifactOptions {
  item: ArtifactPathReference & { isDirectory?: boolean };
  /**
   * Source workspace used to read standalone Markdown previews through the
   * correct Local / Cloud / SSH transport.
   */
  fallbackWorkspace?: WorkspaceModel | null;
  /**
   * Open the artifact in its owning project workspace with the file tree collapsed.
   * Falls back to the standalone editor when no source workspace can be resolved.
   */
  openInProjectWorkspace?: boolean;
  openDetail?: (route: 'extension-browser', params: { url: string; nonce: number }) => void;
}

export async function openArtifact({
  item,
  fallbackWorkspace,
  openInProjectWorkspace = false,
  openDetail,
}: OpenArtifactOptions) {
  const fullPath = resolveArtifactFilePath(item);
  const ext = getArtifactFileExt(fullPath);
  if (ext === 'html' || ext === 'htm') {
    // Mobile + web: surface a slim full-screen preview instead of the heavy
    // multi-tab BrowserEditorPane. The pane's URL bar / device switcher /
    // selector chrome doesn't fit phone viewports and the iframe also can't
    // load `file://` artifacts in web mode — route through the proxy.

    if (openDetail) {
      // Web (non-mobile) needs the HTTP proxy URL because iframes can't load
      // `file://`. Desktop + SSH remote project: route through the remote
      // tRPC `static-proxy-page` so the file is fetched from the remote host.
      // Local desktop projects keep the historical `file://` URL.
      let browserUrl: string;
        browserUrl = createArtifactFileUrl(fullPath);
      openDetail('extension-browser', { url: browserUrl, nonce: Date.now() });
      return;
    }
  }

  if (item.isDirectory || !ext) {
    void ipcService.file.openPath(fullPath);
    return;
  }

  // Most artifact surfaces open in the standalone editor pane. Callers that
  // explicitly request project context route to the resolved source workspace.
  // The standalone default avoids routing to the originating task workspace because:
  //   * Manager-produced files would otherwise mount the Manager workspace's
  //     file explorer alongside the file.
  //   * Task workspaces (git worktrees) may be deleted or unavailable after a
  //     restart, while editors like CsvEditorPane resolve `filePath` relative
  //     to `project.activeWorkspace` — mixing those two roots produces
  //     ENOENT errors even though the file exists on disk.
  // The standalone editor pane takes the resolved absolute path verbatim and
  // delegates pdf / office / zip etc. to OS shell open via openFileIntent.
  const sourceWorkspace =
    openInProjectWorkspace || ext === 'md' || ext === 'mdx'
      ? resolveArtifactSourceWorkspace(item, fullPath, fallbackWorkspace)
      : undefined;
  if (ext === 'md' || ext === 'mdx') {
    try {
      const stat = sourceWorkspace
        ? await sourceWorkspace.transport.file.getFileStat(
            sourceWorkspace.projectId,
            fullPath,
            sourceWorkspace.id,
          )
        : await ipcService.file.getFileStat(0, fullPath);
      if (!stat?.isFile) {
        appViewModel.showErrorToast(t`File unavailable`, new Error(fullPath));
        return;
      }
    } catch {
      // Let the editor surface transport errors instead of reporting them as missing files.
    }
  }
  if (openInProjectWorkspace && sourceWorkspace) {
    void openFileIntent({
      workspaceId: sourceWorkspace.id,
      servicesKey: sourceWorkspace.key,
      projectId: sourceWorkspace.projectId,
      projectSource: sourceWorkspace.runtime.source,
      filePath: fullPath,
      fileTreeVisible: false,
      delegateSystemOpen: true,
    });
    return;
  }
  void openFileIntent({
    workspaceId: STANDALONE_WORKSPACE_ID,
    filePath: fullPath,
    delegateSystemOpen: true,
    ...(sourceWorkspace
      ? {
          markdownSourceContext: {
            sourceId: sourceWorkspace.key,
            projectId: sourceWorkspace.projectId,
            workingDir: sourceWorkspace.path,
            transport: sourceWorkspace.transport,
          },
        }
      : {}),
  });
}

export async function downloadArtifactToLocal(item: ArtifactPathReference) {
  return false;

}

export async function downloadFilePathToLocal(filePath: string) {
  return false;

}
