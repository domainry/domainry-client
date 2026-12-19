/**
 * AddToChatWidget - Monaco Editor 的 ContentWidget 实现
 *
 * 职责：
 * 1. 实现 Monaco Editor 的 IContentWidget 接口
 * 2. 使用 React Portal 渲染 AddToChatButton 组件
 * 3. 管理 widget 的位置和显示/隐藏状态
 */

import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import * as monaco from 'monaco-editor';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AddToChatButton } from '../../components/AddToChat/AddToChatButton';

export class AddToChatWidget implements monaco.editor.IContentWidget {
  private readonly domNode: HTMLElement;
  private root: Root;
  private position: monaco.editor.IContentWidgetPosition | null = null;
  private isDisposed = false;
  private themeObserver: MutationObserver | null = null;
  private isMouseDown = false;
  private pendingSelection: monaco.Selection | null = null;

  constructor(
    private readonly editor: monaco.editor.IStandaloneCodeEditor,
    private readonly onClick: () => void,
  ) {
    // 创建 DOM 容器
    this.domNode = document.createElement('div');
    this.domNode.className = 'add-to-chat-widget-container';
    this.domNode.style.zIndex = '100';

    // 使用 React Portal 渲染按钮组件
    this.root = createRoot(this.domNode);
    this.renderButton();

    // 监听主题变化
    this.observeThemeChanges();

    // 追踪鼠标状态，拖选期间延迟显示
    this.setupMouseTracking();
  }

  /**
   * 获取当前主题
   */
  private getCurrentTheme(): 'light' | 'dark' {
    const root = document.documentElement;
    return root.classList.contains('light') ? 'light' : 'dark';
  }

  /**
   * 渲染按钮
   */
  private renderButton(): void {
    if (this.isDisposed) return;
    const theme = this.getCurrentTheme();
    this.root.render(
      React.createElement(
        I18nProvider,
        { i18n },
        React.createElement(AddToChatButton, { onClick: this.onClick, theme }),
      ),
    );
  }

  /**
   * 监听主题变化并重新渲染
   */
  private observeThemeChanges(): void {
    this.themeObserver = new MutationObserver(() => {
      this.renderButton();
    });

    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  /**
   * Widget 唯一标识
   */
  getId(): string {
    return 'add-to-chat-widget';
  }

  /**
   * 获取 Widget 的 DOM 节点
   */
  getDomNode(): HTMLElement {
    return this.domNode;
  }

  /**
   * 获取 Widget 的位置配置
   */
  getPosition(): monaco.editor.IContentWidgetPosition | null {
    return this.position;
  }

  /**
   * 追踪编辑器 DOM 的鼠标按下/释放状态，
   * 拖选期间暂存选区，松开鼠标后再显示 widget。
   */
  private setupMouseTracking(): void {
    const editorDom = this.editor.getDomNode();
    if (!editorDom) return;

    editorDom.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
  }

  private readonly handleMouseDown = () => {
    this.isMouseDown = true;
    this.pendingSelection = null;
  };

  private readonly handleMouseUp = () => {
    if (!this.isMouseDown) return;
    this.isMouseDown = false;

    if (this.pendingSelection) {
      this.applyPosition(this.pendingSelection);
      this.pendingSelection = null;
    }
  };

  /**
   * 更新 Widget 位置（根据选区）。
   * 若鼠标正在拖选，则暂存选区，待松开后再显示。
   */
  updatePosition(selection: monaco.Selection): void {
    if (this.isMouseDown) {
      this.pendingSelection = selection;
      return;
    }
    this.applyPosition(selection);
  }

  private applyPosition(selection: monaco.Selection): void {
    const cursorPosition = selection.getPosition();

    this.position = {
      position: {
        lineNumber: cursorPosition.lineNumber,
        column: cursorPosition.column,
      },
      preference: [
        monaco.editor.ContentWidgetPositionPreference.BELOW,
        monaco.editor.ContentWidgetPositionPreference.ABOVE,
      ],
    };
    this.editor.layoutContentWidget(this);
  }

  /**
   * 隐藏 Widget
   */
  hide(): void {
    this.pendingSelection = null;
    this.position = null;
    this.editor.layoutContentWidget(this);
  }

  /**
   * 销毁 Widget
   */
  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    const editorDom = this.editor.getDomNode();
    if (editorDom) {
      editorDom.removeEventListener('mousedown', this.handleMouseDown);
    }
    window.removeEventListener('mouseup', this.handleMouseUp);

    if (this.themeObserver) {
      this.themeObserver.disconnect();
      this.themeObserver = null;
    }

    this.editor.removeContentWidget(this);

    // This widget owns a nested React root. Monaco can dispose it while the
    // parent editor root is still rendering, so defer unmounting to the next task.
    const root = this.root;
    setTimeout(() => root.unmount(), 0);
  }
}
