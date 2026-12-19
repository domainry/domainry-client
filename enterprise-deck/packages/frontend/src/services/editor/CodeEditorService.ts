/**
 * CodeEditorService - 自定义 Monaco 的文件跳转行为
 *
 * Monaco Standalone 默认的 "Go to Definition" 只能在当前编辑器内跳转。
 * 该模块提供函数来 patch 编辑器实例，使其能跨文件跳转。
 *
 * 注意事项：
 * - 使用 Monaco 内部 API (_codeEditorService)，可能在未来版本中失效
 * - 只处理跨文件跳转（目标文件与当前文件不同）
 * - 同文件内跳转由 Monaco 默认处理
 * - 跨文件跳转会自动记录到导航历史，支持 Go Back / Go Forward
 */

import type * as monaco from 'monaco-editor';
import { isAbsolute, normalizePath } from '../../platform/common/path';
import type { EditorService } from './EditorService';

/**
 * Normalize file path for navigation history consistency
 * Ensures paths are absolute and normalized
 */
function normalizeNavUri(path: string): string {
  const normalized = normalizePath(path);
  // Fix malformed paths from LSP that may lose leading /
  if (!isAbsolute(normalized) && !normalized.startsWith('/')) {
    // Check if it looks like a Unix absolute path missing the leading /
    const unixRoots = ['opt/', 'usr/', 'var/', 'etc/', 'home/', 'tmp/', 'Library/', 'Users/'];
    if (unixRoots.some(root => normalized.startsWith(root))) {
      return `/${normalized}`;
    }
  }
  return normalized;
}

interface IResourceInput {
  resource: { path: string; fsPath?: string };
  options?: {
    selection?: {
      startLineNumber: number;
      startColumn: number;
      endLineNumber?: number;
      endColumn?: number;
    };
    preserveFocus?: boolean;
    pinned?: boolean;
  };
}

interface ICodeEditorServiceInternal {
  openCodeEditor: (
    input: IResourceInput,
    source: monaco.editor.ICodeEditor | null,
    sideBySide?: boolean,
  ) => Promise<monaco.editor.ICodeEditor | null>;
}

/**
 * Patch 编辑器实例，使 Go to Definition 能跨文件跳转
 * @param editor Monaco 编辑器实例
 * @param editorService 项目的 EditorService 实例
 * @param groupId 编辑器分组 ID
 */
export function patchEditorForCrossFileNavigation(
  editor: monaco.editor.IStandaloneCodeEditor,
  editorService: EditorService,
  groupId: string,
): void {
  const internalEditor = editor as unknown as { _codeEditorService?: ICodeEditorServiceInternal };
  const codeEditorService = internalEditor._codeEditorService;

  if (!codeEditorService) {
    console.warn(
      '[CodeEditorService] Cannot find _codeEditorService, cross-file navigation disabled',
    );
    return;
  }

  const originalOpenCodeEditor = codeEditorService.openCodeEditor.bind(codeEditorService);

  codeEditorService.openCodeEditor = async (
    input: IResourceInput,
    source: monaco.editor.ICodeEditor | null,
    sideBySide?: boolean,
  ): Promise<monaco.editor.ICodeEditor | null> => {
    const result = await originalOpenCodeEditor(input, source, sideBySide);

    if (result !== null) {
      return result;
    }

    // Cross-file navigation: record current position before jumping
    const rawTargetPath = input.resource.fsPath || input.resource.path;
    // Normalize target path to ensure consistency with model.uri.path
    const targetPath = normalizeNavUri(rawTargetPath);
    const lineNumber = input.options?.selection?.startLineNumber;
    const lineNumberEnd = input.options?.selection?.endLineNumber;

    // Use source editor (the one triggering the navigation) instead of the patched editor
    // This ensures we get the correct model/position when navigating from different files
    const sourceEditor = source || editor;
    const currentModel = sourceEditor.getModel();
    const currentPosition = sourceEditor.getPosition();

    if (currentModel && currentPosition) {
      // Use normalized path for consistency
      const currentUri = normalizeNavUri(currentModel.uri.path);
      editorService.navigationHistory.recordNavigation({
        groupId,
        uri: currentUri,
        position: {
          lineNumber: currentPosition.lineNumber,
          column: currentPosition.column,
        },
        viewState: editor.saveViewState(),
      });
    }

    try {
      await editorService.openFile(targetPath, groupId, {
        lineNumber,
        lineNumberEnd,
      });

      // Record the destination position after navigation
      editorService.navigationHistory.recordNavigation({
        groupId,
        uri: targetPath,
        position: {
          lineNumber: lineNumber ?? 1,
          column: 1,
        },
      });
    } catch (error) {
      console.error('[CodeEditorService] Failed to open file:', error);
    }

    return null;
  };
}
