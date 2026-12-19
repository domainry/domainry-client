/**
 * useWorkspaceEditor - Hook for accessing WorkspaceEditorContext
 *
 * Separated from WorkspaceEditorProvider to satisfy react-refresh/only-export-components rule.
 */

import { useContext } from 'react';
import { WorkspaceEditorContext, type WorkspaceEditorContextValue } from './WorkspaceEditorContext';

/**
 * useWorkspaceEditor - 获取 WorkspaceEditorContext，若不在 Provider 内则抛出错误
 */
export function useWorkspaceEditor(): WorkspaceEditorContextValue {
  const context = useContext(WorkspaceEditorContext);

  if (!context) {
    throw new Error('useWorkspaceEditor must be used within WorkspaceEditorProvider');
  }
  return context;
}

/**
 * useWorkspaceEditorOptional - 可选版本的 Hook，不会抛出错误
 * 用于组件探测当前是否已在 WorkspaceEditorProvider 包裹内
 */
export function useWorkspaceEditorOptional(): WorkspaceEditorContextValue | null {
  const context = useContext(WorkspaceEditorContext);
  return context;
}
