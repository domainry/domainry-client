/**
 * useMonacoVisibilityFix - 修复应用切换到后台再恢复时编辑器显示空白的问题
 *
 * 问题根因：
 * - Electron 应用切换到后台时 document.hidden = true
 * - ResizeObserver 可能在此期间暂停
 * - Allotment 分屏容器恢复可见时需要时间重新计算布局
 * - Monaco Editor 的 automaticLayout 依赖 ResizeObserver，可能错过正确的布局时机
 *
 * 解决方案：
 * - 监听 visibilitychange 事件
 * - 页面恢复可见时延迟调用 editor.layout() 强制重新计算布局
 * - 延迟 100ms 确保 Allotment 已完成布局计算
 */

import { useEffect, type RefObject } from 'react';
import type * as monaco from 'monaco-editor';

// 延迟执行 layout 的时间（ms），确保 Allotment 等容器已完成布局计算
const LAYOUT_DELAY_MS = 100;

export type MonacoEditor =
  | monaco.editor.IStandaloneCodeEditor
  | monaco.editor.IStandaloneDiffEditor
  | null;

/**
 * 修复 Monaco Editor 在页面可见性恢复时的布局问题
 *
 * @param editorRef - Monaco 编辑器实例的 ref
 *
 * @example
 * ```tsx
 * const editorRef = useRef<monaco.editor.IStandaloneCodeEditor>(null);
 * useMonacoVisibilityFix(editorRef);
 * ```
 */
export function useMonacoVisibilityFix(editorRef: RefObject<MonacoEditor>): void {
  useEffect(() => {
    // 保存 timer 引用，以便在 cleanup 时清理
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleVisibilityChange = () => {
      // 只在页面从不可见变为可见时处理
      if (!document.hidden && editorRef.current) {
        // 延迟执行，确保 Allotment 等容器的布局已更新
        timer = setTimeout(() => {
          editorRef.current?.layout();
          timer = null;
        }, LAYOUT_DELAY_MS);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      // 组件卸载时清理未执行的 timer，防止内存泄漏
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
  }, [editorRef]);
}
