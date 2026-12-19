/**
 * ChangesEditorPane - 渲染 changes 列表查看器
 *
 * Uses native scrolling with a bounded Monaco editor pool.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { FileDiff } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo } from 'react';
import type { ChangesEditorInput } from '../../../services/editor/ChangesEditorInput';
import type { ChangesEditorModel } from '../../../services/editor/ChangesEditorModel';
import type { EditorPanelPage } from '../../MonacoDiffViewer/logEditorPanel';
import { MonacoDiffViewer } from '../../MonacoDiffViewer';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

export interface ChangesEditorPaneProps {
  input: ChangesEditorInput;
}

/**
 * 根据 ChangesEditorInput 的唯一标识生成 viewStateId
 *
 * 支持三种类型：
 * - Step Changes: step:{sessionId}:{fromCheckpointId}:{toCheckpointId}
 * - Task Changes: task:{sessionId}
 * - Commit Diff: commit:{projectId}:{commitHash}
 */
function generateViewStateId(input: ChangesEditorInput): string | undefined {
  if (input.sessionId && input.fromCheckpointId && input.toCheckpointId) {
    return `step:${input.sessionId}:${input.fromCheckpointId}:${input.toCheckpointId}`;
  } else if (input.sessionId) {
    return `task:${input.sessionId}`;
  } else if (input.commitHash && input.projectId) {
    return `commit:${input.projectId}:${input.commitHash}`;
  }
  return undefined;
}

function getTelemetryPage(input: ChangesEditorInput): EditorPanelPage {
  if (input.fromCheckpointId && input.toCheckpointId) {
    return 'step_changes';
  }
  return 'task_changes';
}

export const ChangesEditorPane = observer((props: ChangesEditorPaneProps) => {
  useLingui();
  const { input } = props;
  const { editorGroupStore: store, editorService } = useWorkspaceEditor();

  // 生成持久化唯一标识
  const viewStateId = useMemo(() => generateViewStateId(input), [input]);
  const telemetryPage = useMemo(() => getTelemetryPage(input), [input]);

  // 订阅加载/错误状态
  const isLoading = store.useStore(s => s.loadingEditors.get(input.id) ?? false);
  const error = store.useStore(s => s.editorErrors.get(input.id) ?? null);

  // 加载 model
  useEffect(() => {
    let mounted = true;

    const loadModel = async () => {
      try {
        const state = store.getState();
        state.setEditorLoading(input.id, true);
        state.setEditorError(input.id, null);

        await input.resolve();

        if (!mounted) return;
      } catch (err) {
        console.error('Failed to load changes:', err);
        if (mounted) {
          const errorMessage = err instanceof Error ? err.message : t`Failed to load changes`;
          store.getState().setEditorError(input.id, errorMessage);
        }
      } finally {
        if (mounted) {
          store.getState().setEditorLoading(input.id, false);
        }
      }
    };

    void loadModel();

    return () => {
      mounted = false;
    };
  }, [input, store]);

  // 获取 model
  const model = input['cachedModel'] as ChangesEditorModel | undefined;

  // 打开文件的处理函数 - 使用 EditorService 在默认编辑器组中打开文件
  const handleOpenFile = async (filePath: string) => {
    await editorService.openFile(filePath, 'default');
  };

  // 清空跳转目标，滚动完成后调用，使后续恢复时使用持久化的滚动位置
  const handleClearRevealTarget = useCallback(() => {
    input.setRevealTarget(undefined, undefined, undefined);
  }, [input]);

  // Show initial loading state
  if (isLoading || !model) {
    return (
      <div className='flex items-center justify-center h-full text-default-500'>
        <div className='text-xs'>{t`Loading changes…`}</div>
      </div>
    );
  }

  // Calculate loading progress for the ring indicator
  const loadingProgress = model.preloadComplete ? undefined : model.preloadProgress;

  if (error || model.error) {
    const handleRetryLoadDiff = async () => {
      const state = store.getState();
      state.setEditorError(input.id, null);
      state.setEditorLoading(input.id, true);

      try {
        await model.load();
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : t`Failed to load changes`;
        state.setEditorError(input.id, errorMessage);
      } finally {
        state.setEditorLoading(input.id, false);
      }
    };

    return (
      <div className='flex flex-col items-center justify-center h-full gap-4 p-6'>
        <FileDiff size={48} className='text-warning-500' />
        <div className='text-center max-w-md'>
          <p className='text-warning-500 font-semibold mb-2'>{t`Failed to load changes`}</p>
          <pre className='text-sm text-default-400 bg-default-100 dark:bg-default-800 p-3 rounded-md max-w-full max-h-40 overflow-auto font-mono text-left whitespace-pre-wrap break-words mb-4'>
            {error || model.error}
          </pre>
          <div className='flex justify-center'>
            <span
              onClick={isLoading ? undefined : handleRetryLoadDiff}
              className={`text-sm font-medium ${
                isLoading
                  ? 'text-default-400 cursor-not-allowed'
                  : 'text-primary hover:text-primary-600 cursor-pointer hover:underline'
              } transition-colors`}
            >
              {t`Load Diff`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Render the shared Monaco diff viewer.
  // 直接传递 model 数据和加载方法，不使用内部 hook
  return (
    <div className='h-full w-full'>
      <MonacoDiffViewer
        diffEntries={model.diffEntries}
        isLoading={model.isLoading}
        error={model.error}
        onLoadFileContent={filePath => model.loadFileContent(filePath)}
        targetFile={input.targetFile}
        targetLine={input.targetLine}
        targetLineEnd={input.targetLineEnd}
        revealIntent={input.revealIntent}
        onOpenFileInEditor={handleOpenFile}
        viewStateId={viewStateId}
        onClearRevealTarget={handleClearRevealTarget}
        loadingProgress={loadingProgress}
        telemetryPage={telemetryPage}
      />
    </div>
  );
});

ChangesEditorPane.displayName = 'ChangesEditorPane';
