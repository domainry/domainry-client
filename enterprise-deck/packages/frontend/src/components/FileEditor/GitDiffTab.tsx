import { DiffEditor, loader } from '@monaco-editor/react';
import { Trans } from '@lingui/react/macro';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { ThemeStore } from '../../models/theme';
import '../../monaco-worker';
import { ipcService } from '../../services/IPCService';
import { joinPathSegments } from '../../utils/filePath';
import { toastController } from '@/components/Toast';
import { logEditorPanelDisplay } from '../MonacoDiffViewer/logEditorPanel';

// Configure Monaco to use the local bundled version instead of CDN
loader.config({ monaco });

interface GitDiffTabProps {
  projectId: number;
  filePath: string;
  staged: boolean;
}

const getFileLanguage = (filePath: string): string => {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const languageMap: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    java: 'java',
    cpp: 'cpp',
    c: 'c',
    cs: 'csharp',
    go: 'go',
    rs: 'rust',
    rb: 'ruby',
    php: 'php',
    html: 'html',
    css: 'css',
    scss: 'scss',
    less: 'less',
    json: 'json',
    xml: 'xml',
    yaml: 'yaml',
    yml: 'yaml',
    md: 'markdown',
    sh: 'shell',
    sql: 'sql',
    vue: 'vue',
  };
  return languageMap[ext || ''] || 'plaintext';
};

export const GitDiffTab = observer((props: GitDiffTabProps) => {
  const { projectId, filePath, staged } = props;
  const themeStore = useService(ThemeStore);
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [diffData, setDiffData] = useState<{
    before: string;
    after: string;
    language?: string;
  } | null>(null);
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasRevealedFirstDiffRef = useRef(false);
  const diffUpdateDisposableRef = useRef<monaco.IDisposable | null>(null);
  const [editorInstanceToken, setEditorInstanceToken] = useState(0);

  // 保存文件到磁盘
  const saveFile = useCallback(
    async (content: string) => {
      try {
        const project = appController.projects.find(p => p.id === projectId);
        if (!project) {
          throw new Error('Project not found');
        }

        const fullPath = joinPathSegments(project.path, filePath);
        await ipcService.file.writeFile(projectId, fullPath, content);

        // 重新加载 diff 以更新显示
        const gitModel = project.activeWorkspace?.multiRepoModel.activeGitModel;
        if (!gitModel) throw new Error('Git model not found');
        const result = await gitModel.getFileDiff(filePath, staged);
        setDiffData(result);
      } catch (err) {
        console.error('Failed to save file:', err);
        toastController.error({ title: 'Error', description: 'Failed to save file' });
      }
    },
    [projectId, filePath, staged],
  );

  // 处理编辑器挂载
  const handleEditorMount = useCallback(
    (editor: monaco.editor.IStandaloneDiffEditor) => {
      diffEditorRef.current = editor;
      // 释放之前的 diff 订阅，避免重复触发
      diffUpdateDisposableRef.current?.dispose();
      diffUpdateDisposableRef.current = null;
      setEditorInstanceToken(token => token + 1);

      // 只对 unstaged 文件监听内容变化
      if (!staged) {
        const modifiedEditor = editor.getModifiedEditor();
        const model = modifiedEditor.getModel();

        if (model) {
          model.onDidChangeContent(() => {
            // 清除之前的自动保存定时器
            if (autoSaveTimerRef.current) {
              clearTimeout(autoSaveTimerRef.current);
            }

            // 设置新的自动保存定时器（延迟 1 秒）
            autoSaveTimerRef.current = setTimeout(() => {
              const newContent = model.getValue();
              void saveFile(newContent);
            }, 1000);
          });
        }
      }
    },
    [staged, saveFile],
  );

  useEffect(() => {
    const loadDiff = async () => {
      setLoading(true);
      setError(null);

      try {
        const project = appController.projects.find(p => p.id === projectId);
        if (!project) {
          throw new Error('Project not found');
        }

        const gitModel = project.activeWorkspace?.multiRepoModel.activeGitModel;
        if (!gitModel) throw new Error('Git model not found');
        const result = await gitModel.getFileDiff(filePath, staged);
        setDiffData(result);
      } catch (err) {
        console.error('Failed to load git diff:', err);
        setError(err instanceof Error ? err.message : 'Failed to load diff');
      } finally {
        setLoading(false);
      }
    };

    loadDiff();
  }, [projectId, filePath, staged]);

  useEffect(() => {
    hasRevealedFirstDiffRef.current = false;
  }, [projectId, filePath, staged]);

  const hasLoggedDisplayRef = useRef(false);
  useEffect(() => {
    if (staged && !hasLoggedDisplayRef.current) {
      hasLoggedDisplayRef.current = true;
      logEditorPanelDisplay({ page: 'staged_changes' });
    }
  }, []);

  // 清理自动保存定时器
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      diffUpdateDisposableRef.current?.dispose();
      diffUpdateDisposableRef.current = null;
      diffEditorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const diffEditor = diffEditorRef.current;
    if (!diffEditor) return;

    const pickLineNumber = (...values: Array<number | undefined>) =>
      values.find(value => typeof value === 'number' && value > 0);

    const revealFirstDiff = () => {
      if (hasRevealedFirstDiffRef.current) return;

      const lineChanges = diffEditor.getLineChanges();
      if (!lineChanges || lineChanges.length === 0) {
        return;
      }

      const firstChange = lineChanges[0];
      const modifiedLine = pickLineNumber(
        firstChange.modifiedStartLineNumber,
        firstChange.modifiedEndLineNumber,
      );
      const originalLine = pickLineNumber(
        firstChange.originalStartLineNumber,
        firstChange.originalEndLineNumber,
      );
      const targetLine = modifiedLine ?? originalLine ?? 1;
      const targetEditor =
        modifiedLine !== undefined && modifiedLine > 0
          ? diffEditor.getModifiedEditor()
          : diffEditor.getOriginalEditor();

      if (!targetEditor) {
        return;
      }

      if (!targetEditor.getModel()) {
        return;
      }

      try {
        targetEditor.revealLineInCenter(targetLine);
        targetEditor.setPosition({ lineNumber: targetLine, column: 1 });
        targetEditor.focus();
      } catch {
        return;
      }

      hasRevealedFirstDiffRef.current = true;
    };

    // 替换旧的订阅，保证只有一个监听生效
    diffUpdateDisposableRef.current?.dispose();
    const disposable = diffEditor.onDidUpdateDiff(() => {
      revealFirstDiff();
    });
    diffUpdateDisposableRef.current = disposable;

    revealFirstDiff();

    return () => {
      disposable?.dispose();
      if (diffUpdateDisposableRef.current === disposable) {
        diffUpdateDisposableRef.current = null;
      }
    };
  }, [diffData, filePath, staged, editorInstanceToken]);

  const diffEditorOptions = useMemo<monaco.editor.IDiffEditorOptions>(
    () => ({
      readOnly: staged, // unstaged 文件允许编辑，staged 文件只读
      renderSideBySide: true,
      useInlineViewWhenSpaceIsLimited: true, // 空间不足时自动切换到 inline 模式
      ignoreTrimWhitespace: false,
      renderIndicators: true,
      originalEditable: false, // 左侧（原始内容）始终不可编辑
      automaticLayout: true,
      scrollBeyondLastLine: false,
      minimap: { enabled: true },
      fontSize: 13,
      lineNumbers: 'on',
      renderLineHighlight: 'all',
      scrollbar: {
        vertical: 'visible',
        horizontal: 'visible',
        useShadows: false,
        verticalScrollbarSize: 10,
        horizontalScrollbarSize: 10,
      },
      diffWordWrap: 'off',
      wordWrap: 'off',
      folding: true,
      glyphMargin: true,
      lineDecorationsWidth: 10,
      overviewRulerLanes: 3,
      diffAlgorithm: 'advanced',
    }),
    [staged],
  );

  if (loading) {
    return (
      <div className='flex items-center justify-center h-full'>
        <div className='text-clear-600 text-sm'>
          <Trans>Loading diff…</Trans>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className='flex items-center justify-center h-full'>
        <div className='text-red-500 text-sm'>{error}</div>
      </div>
    );
  }

  if (!diffData) {
    return (
      <div className='flex items-center justify-center h-full'>
        <div className='text-clear-600 text-sm'>
          <Trans>No diff data available</Trans>
        </div>
      </div>
    );
  }

  const language = diffData.language || getFileLanguage(filePath);

  return (
    <div className='h-full w-full'>
      <DiffEditor
        height='100%'
        theme={themeName}
        original={diffData.before}
        modified={diffData.after}
        language={language}
        options={diffEditorOptions}
        onMount={handleEditorMount}
        loading={
          <div className='flex items-center justify-center h-full'>
            <div className='text-clear-600 text-sm'>
              <Trans>Loading editor…</Trans>
            </div>
          </div>
        }
      />
    </div>
  );
});
