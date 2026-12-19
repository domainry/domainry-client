import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { highlightSelectionMatches } from '@codemirror/search';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { Ctx } from '@milkdown/ctx';
import type { Node } from '@milkdown/prose/model';
import { TextSelection } from '@milkdown/prose/state';
import type { EditorView as MilkdownEditorView, NodeView } from '@milkdown/prose/view';
import { I18nProvider } from '@lingui/react';
import { createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';

import CodeBlock from '@components/CodeBlock';
import { markdownI18nCtx } from '@plugins/i18n';

/**
 * Milkdown 代码块 NodeView 类
 * 用于在 Milkdown 编辑器中自定义渲染代码块节点
 * 直接使用 CodeMirror 实现，便于同步焦点、选中态等状态
 */
export class CodeBlockView implements NodeView {
  // 代码块容器 DOM 元素
  dom: HTMLDivElement;
  // ProseMirror 节点，包含代码内容和属性
  node: Node;
  // Milkdown 编辑器视图实例
  view: MilkdownEditorView;
  // 获取当前节点在文档中位置的函数
  getPos: () => number | undefined;
  // CodeMirror 编辑器视图实例
  cmView: EditorView | null;
  // 用于动态切换当前行高亮的 Compartment 实例
  activeLineCompartment: Compartment;
  // 用于动态切换行号栏高亮的 Compartment 实例
  activeLineGutterCompartment: Compartment;
  // 用于动态加载语言扩展的 Compartment 实例
  languageCompartment: Compartment;
  // 标记是否正在从外部更新内容，防止循环更新
  updating: boolean;
  // 延迟 forwardSelection 的 rAF handle，避免与 syncToMilkdown 竞争
  private forwardSelectionRafId: number | null;
  // React Root 实例
  root: Root;
  // ctx
  ctx: Ctx;

  /**
   * 构造函数，创建代码块视图
   * @param node - ProseMirror 节点
   * @param view - Milkdown 编辑器视图
   * @param getPos - 获取节点位置的函数
   */
  constructor(node: Node, view: MilkdownEditorView, getPos: () => number | undefined, ctx: Ctx) {
    this.node = node;
    this.ctx = ctx;
    this.view = view;
    this.getPos = getPos;
    this.updating = false;
    this.forwardSelectionRafId = null;
    this.cmView = null;
    this.activeLineCompartment = new Compartment();
    this.activeLineGutterCompartment = new Compartment();
    this.languageCompartment = new Compartment();

    // 创建容器 DOM 并挂载 React 组件
    this.dom = document.createElement('div');
    this.root = createRoot(this.dom);
    this.render();
  }

  // ==================== 自定义方法 ====================

  /**
   * 初始化 CodeMirror 编辑器
   * @param container - 编辑器挂载容器
   */
  initCodeMirror(container: HTMLDivElement) {
    if (this.cmView) {
      container.appendChild(this.cmView.dom);
      return;
    }

    const state = EditorState.create({
      doc: this.node.textContent,
      extensions: [
        lineNumbers(), // 显示行号
        EditorView.lineWrapping, // 自动换行
        this.activeLineGutterCompartment.of([]), // 行号栏高亮（初始禁用，获得焦点时启用）
        this.activeLineCompartment.of([]), // 当前行高亮（初始禁用，获得焦点时启用）
        history(), // 撤销/重做历史记录
        closeBrackets(), // 自动闭合括号
        bracketMatching(), // 括号匹配高亮
        indentOnInput(), // 智能缩进
        highlightSelectionMatches(), // 选中内容匹配高亮
        syntaxHighlighting(defaultHighlightStyle), // 语法高亮样式
        this.languageCompartment.of([]), // 语言扩展（异步加载）
        keymap.of([
          ...defaultKeymap, // 默认快捷键
          ...historyKeymap, // 撤销/重做快捷键
          ...closeBracketsKeymap, // 括号相关快捷键
        ]),
        // 监听编辑器更新事件
        EditorView.updateListener.of(update => this.handleCMUpdate(update)),
      ],
    });

    this.cmView = new EditorView({
      state,
    });

    container.appendChild(this.cmView.dom);

    // 异步加载语言扩展
    this.loadLanguage(this.node.attrs.language);
  }

  /**
   * 异步加载语言扩展
   * @param language - 语言标识字符串
   */
  loadLanguage(language: string) {
    if (!language || !this.cmView) return;

    const langName = language.toLowerCase();
    const langDesc = languages.find(
      lang =>
        lang.name.toLowerCase() === langName || lang.alias.some(a => a.toLowerCase() === langName),
    );

    if (langDesc) {
      langDesc.load().then(langSupport => {
        if (this.cmView) {
          this.cmView.dispatch({
            effects: this.languageCompartment.reconfigure(langSupport),
          });
        }
      });
    }
  }

  render() {
    this.root.render(
      createElement(
        I18nProvider,
        { i18n: this.ctx.get(markdownI18nCtx.key) },
        createElement(CodeBlock, {
          language: this.node.attrs.language || '',
          content: this.node.textContent,
          ctx: this.ctx,
          onEditorMount: (container: HTMLDivElement) => this.initCodeMirror(container),
        }),
      ),
    );
  }

  /**
   * 处理 CodeMirror 更新事件
   * @param update - CodeMirror 更新对象
   */
  handleCMUpdate(update: { docChanged: boolean; focusChanged: boolean; view: EditorView }) {
    // 焦点变化时切换当前行高亮
    if (update.focusChanged) {
      const hasFocus = update.view.hasFocus;
      update.view.dispatch({
        effects: [
          this.activeLineCompartment.reconfigure(hasFocus ? highlightActiveLine() : []),
          this.activeLineGutterCompartment.reconfigure(hasFocus ? highlightActiveLineGutter() : []),
        ],
      });

      // 如果获得焦点，同步 Milkdown 的选区到代码块位置
      if (hasFocus) {
        this.forwardSelection();
      }
    }

    // 内容变化时同步到 Milkdown
    if (update.docChanged && !this.updating) {
      this.syncToMilkdown();
    }
  }

  /**
   * 将 CodeMirror 的内容同步到 Milkdown 文档
   */
  syncToMilkdown() {
    const pos = this.getPos();
    if (pos === undefined || !this.cmView) return;

    const newContent = this.cmView.state.doc.toString();
    const { state, dispatch } = this.view;

    // 创建事务，替换节点内容
    const tr = state.tr.replaceWith(
      pos + 1,
      pos + 1 + this.node.content.size,
      newContent ? state.schema.text(newContent) : [],
    );
    dispatch(tr);
  }

  /**
   * 将选区信息同步到 Milkdown
   * 当 CodeMirror 获得焦点时，更新 Milkdown 的选区位置
   * 使用 rAF 延迟派发，避免与 syncToMilkdown 在同一帧内竞争，
   * 防止 Blink 在 ShapeResult 过渡状态下计算 caret 导致的崩溃。
   */
  forwardSelection() {
    if (this.forwardSelectionRafId !== null) {
      cancelAnimationFrame(this.forwardSelectionRafId);
    }
    this.forwardSelectionRafId = requestAnimationFrame(() => {
      this.forwardSelectionRafId = null;

      if (this.updating) return;

      const pos = this.getPos();
      if (pos === undefined) return;

      const { state } = this.view;
      if (state.selection.from >= pos && state.selection.from <= pos + this.node.nodeSize) return;

      try {
        const resolvedPos = state.doc.resolve(pos + 1);
        const newSelection = TextSelection.create(state.doc, resolvedPos.pos);
        this.view.dispatch(state.tr.setSelection(newSelection));
      } catch {
        // pos may be stale if doc changed between rAF schedule and execution
      }
    });
  }

  // ==================== NodeView 接口方法 ====================

  /**
   * [NodeView] 节点更新时调用，判断是否可以复用当前视图
   * @param node - 新的节点
   * @returns 是否复用当前视图
   */
  update(node: Node): boolean {
    // 节点类型不同则不复用
    if (node.type !== this.node.type) {
      return false;
    }

    this.node = node;

    const cmContent = this.cmView?.state.doc.toString() ?? '';
    const nodeContent = node.textContent;
    const isMermaid = node.attrs.language === 'mermaid';
    // 普通代码块：与 CodeMirror 内容对比，相同则跳过渲染
    // mermaid：始终渲染，因为 mermaid 图需要根据 content prop 更新
    const contentChanged = nodeContent !== cmContent;

    if (contentChanged || isMermaid) {
      this.render();

      if (contentChanged && this.cmView) {
        this.updating = true;
        this.cmView.dispatch({
          changes: {
            from: 0,
            to: cmContent.length,
            insert: nodeContent,
          },
        });
        this.updating = false;
      }
    }

    return true;
  }

  /**
   * [NodeView] 选区变化时调用
   * 将 ProseMirror 的选区位置转换为 CodeMirror 内部偏移量
   * @param anchor - ProseMirror 文档中的锚点位置
   * @param head - ProseMirror 文档中的光标位置
   */
  setSelection(anchor: number, head: number) {
    const pos = this.getPos();
    if (pos === undefined || !this.cmView) return;

    // 将 ProseMirror 位置转换为 CodeMirror 偏移量
    // pos + 1 是代码块内容的起始位置
    const offset = pos + 1;
    const cmAnchor = Math.max(0, anchor - offset);
    const cmHead = Math.max(0, head - offset);

    // 确保不超出 CodeMirror 文档长度
    const docLength = this.cmView.state.doc.length;
    const clampedAnchor = Math.min(cmAnchor, docLength);
    const clampedHead = Math.min(cmHead, docLength);

    this.cmView.focus();
    this.cmView.dispatch({
      selection: { anchor: clampedAnchor, head: clampedHead },
    });
  }

  /**
   * [NodeView] 销毁视图，清理 CodeMirror 实例和 React Root
   */
  destroy() {
    if (this.forwardSelectionRafId !== null) {
      cancelAnimationFrame(this.forwardSelectionRafId);
      this.forwardSelectionRafId = null;
    }
    if (this.cmView) {
      this.cmView.destroy();
    }
    this.root.unmount();
  }

  /**
   * [NodeView] 阻止事件冒泡到 Milkdown
   * 返回 true 表示 CodeMirror 处理所有事件
   */
  stopEvent(): boolean {
    return true;
  }

  /**
   * [NodeView] 忽略 DOM 变化，防止 Milkdown 响应 CodeMirror 的 DOM 更新
   */
  ignoreMutation(): boolean {
    return true;
  }
}
