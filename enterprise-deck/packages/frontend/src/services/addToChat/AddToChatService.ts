/**
 * AddToChatService - 管理代码添加到聊天框的核心业务逻辑
 *
 * 职责：
 * 1. 管理 ChatboxController 引用
 * 2. 将选中的代码信息发送到聊天框
 * 3. 使用 mention 节点格式（与拖拽文件一致）
 */

import { TextSelection } from '@tiptap/pm/state';
import type { AttachedImage } from '@verdent/app-shared-ui';
import {
  type KnowledgeSelectionReference,
  type UserMessageBlock,
  type UserMessageContent,
  parseKnowledgeSelectionReference,
} from '@verdent/shared';
import type { ChatboxController } from '../../components/Chatbox/ChatboxController';
import { encodeKnowledgeReference } from '../../components/RichTextEditor/MentionCommand/knowledgeMention';
import { splitTextToParagraphs } from '../../components/RichTextEditor/textUtils';
import type { AddToChatParams, AIMergeParams } from './types';

export interface SkillMentionParams {
  skillId: string;
  name: string;
  displayName?: string;
  description: string;
  hint?: string;
  scope?: 'worker' | 'manager';
}

export enum AddToChatTarget {
  Main = 'main',
  Reply = 'reply',
}

function getBasename(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}

export function insertCommandToChatbox(
  target: ChatboxController | null,
  command: string,
): boolean {
  if (!target || target.editor.isDestroyed) return false;
  try {
    target.editor
      .chain()
      .focus()
      .insertContent([
        { type: 'command', attrs: { title: command } },
        { type: 'text', text: ' ' },
      ])
      .run();
    return true;
  } catch {
    return false;
  }
}

export function insertSkillMentionToChatbox(
  target: ChatboxController | null,
  params: SkillMentionParams,
): boolean {
  if (!target || target.editor.isDestroyed) return false;

  const { skillId, name, displayName, description, scope, hint } = params;

  const content = [
    {
      type: 'mention',
      attrs: {
        type: 'skill',
        title: displayName || name,
        text: name,
        skillId,
        description,
        scope,
      },
    },
    {
      type: 'text',
      text: ' ',
    },
  ];

  try {
    target.editor
      .chain()
      .focus()
      .insertContent(content)
      .setMentionHint(hint ?? null)
      .command(({ tr }) => {
        if (!hint) return true;
        let mentionEndPos: number | null = null;
        tr.doc.descendants((node, pos) => {
          if (node.type.name === 'mention') {
            mentionEndPos = pos + node.nodeSize;
          }
        });
        if (mentionEndPos !== null) {
          tr.setSelection(TextSelection.create(tr.doc, mentionEndPos));
        }
        return true;
      })
      .run();
    return true;
  } catch {
    return false;
  }
}

export class AddToChatService {
  private chatboxController: ChatboxController | null = null;
  private mainBindingRevision = 0;
  private readonly mainBindingListeners = new Set<() => void>();
  /**
   * Reply/topic chatbox controller. Independent from `chatboxController` --
   * only consumed by `insertTextInReply` so callers can route Add-to-Chat
   * actions into the topic composer when a reply thread is open, without
   * disturbing any other behavior on the main chatbox.
   */
  private replyChatboxController: ChatboxController | null = null;

  /**
   * Check if the editor is usable (not destroyed and view is mounted).
   */
  private isEditorReady(controller: ChatboxController): boolean {
    if (controller.editor.isDestroyed) return false;
    try {
      // Access `view` to verify it's mounted; tiptap throws if the view
      // is not available yet.
      return !!controller.editor.view;
    } catch {
      return false;
    }
  }

  bindChatbox(target: AddToChatTarget, controller: ChatboxController): void {
    if (target === AddToChatTarget.Main) {
      this.chatboxController = controller;
      this.mainBindingRevision += 1;
      for (const listener of this.mainBindingListeners) listener();
    } else {
      this.replyChatboxController = controller;
    }
  }

  /**
   * Only the controller that owns a target may release it. During a view
   * switch, React can bind the next Chatbox before cleaning up the previous
   * one; an identity check prevents that stale cleanup from clearing the new
   * binding. Omitting the controller is reserved for owner teardown.
   */
  unbindChatbox(target: AddToChatTarget, controller?: ChatboxController): void {
    const currentController =
      target === AddToChatTarget.Main
        ? this.chatboxController
        : this.replyChatboxController;
    if (controller && currentController !== controller) return;

    if (target === AddToChatTarget.Main) {
      this.chatboxController = null;
    } else {
      this.replyChatboxController = null;
    }
  }

  /** 当前是否已注册主 chatbox controller。 */
  hasChatbox(): boolean {
    return this.chatboxController !== null;
  }

  getMainBindingRevision(): number {
    return this.mainBindingRevision;
  }

  async insertKnowledgeMentionWhenReady(
    value: KnowledgeSelectionReference,
    options: { afterBindingRevision?: number; timeoutMs?: number } = {},
  ): Promise<boolean> {
    const reference = parseKnowledgeSelectionReference(value);
    if (!reference) return false;

    const controller = await this.waitForMainChatbox(
      options.afterBindingRevision,
      options.timeoutMs ?? 10_000,
    );
    if (!controller) return false;

    const content = [
      {
        type: 'mention',
        attrs: {
          text: reference.title,
          title: reference.title,
          type: 'knowledge',
          knowledgeReference: encodeKnowledgeReference(reference),
        },
      },
      { type: 'text', text: ' ' },
    ];

    try {
      controller.editor.chain().focus().insertContent(content).run();
      return true;
    } catch {
      return false;
    }
  }

  private waitForMainChatbox(
    afterBindingRevision: number | undefined,
    timeoutMs: number,
  ): Promise<ChatboxController | null> {
    const resolveCurrent = (): ChatboxController | null => {
      if (
        afterBindingRevision !== undefined &&
        this.mainBindingRevision <= afterBindingRevision
      ) {
        return null;
      }
      const controller = this.chatboxController;
      return controller && this.isEditorReady(controller) ? controller : null;
    };

    const current = resolveCurrent();
    if (current) return Promise.resolve(current);

    return new Promise(resolve => {
      let settled = false;
      const finish = (controller: ChatboxController | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.mainBindingListeners.delete(handleBinding);
        resolve(controller);
      };
      const handleBinding = () => {
        const controller = resolveCurrent();
        if (controller) finish(controller);
      };
      const timeout = window.setTimeout(() => finish(null), timeoutMs);
      this.mainBindingListeners.add(handleBinding);
      handleBinding();
    });
  }

  /**
   * Insert plain text at cursor position in the reply/topic chatbox.
   * Returns false when no reply chatbox is registered so the caller can
   * fall back to the main chatbox path if needed.
   */
  insertTextInReply(text: string): boolean {
    const target = this.replyChatboxController;
    if (!target) return false;
    if (!text.trim()) return true;

    const paragraphs = splitTextToParagraphs(text);
    if (paragraphs.length === 1 && paragraphs[0].content.length > 0) {
      target.editor.chain().focus().insertContent(text).run();
    } else {
      target.editor.chain().focus().insertContent(paragraphs).run();
    }
    return true;
  }

  /**
   * 将代码选区信息发送到聊天框
   *
   * 显示格式：@文件名:起始行-结束行（可点击跳转）
   * 例如：@FileEditorPane.tsx:105-120
   */
  sendCodeToChat(params: AddToChatParams): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }

    const { filePath, startLine, endLine, isDirectory = false, title, code } = params;

    // filePath is required
    if (!filePath) {
      return;
    }

    // 构造 mention 节点内容（参考 TextFileDropController 的实现）
    const content: { type: string; attrs?: Record<string, unknown>; text?: string }[] = [
      {
        type: 'mention',
        attrs: {
          text: filePath,
          title: title ?? getBasename(filePath),
          isDirectory,
          startLine,
          endLine,
          selectContent: code,
        },
      },
    ];
    // 在光标位置插入内容
    this.chatboxController.editor.chain().focus().insertContent(content).run();
  }

  /**
   * Insert AI Merge message into chatbox input
   * Format: "Resolve these N merge conflicts across 1 file and explain your reasoning [File]"
   */
  insertAIMergeMessage(params: AIMergeParams & { clearExisting?: boolean }): boolean {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      return false;
    }

    const { filePath, conflictCount, clearExisting = false } = params;
    if (!filePath || conflictCount === 0) {
      return false;
    }

    const fileName = getBasename(filePath);

    // Build TipTap content with text + conflict mention
    const content: { type: string; attrs?: Record<string, unknown>; text?: string }[] = [
      {
        type: 'text',
        text: `Resolve these ${conflictCount} merge conflicts across 1 file and explain your reasoning `,
      },
      {
        type: 'mention',
        attrs: {
          text: filePath,
          title: fileName,
          type: 'conflict',
        },
      },
    ];

    // 根据 clearExisting 参数决定是否清空现有内容
    const chain = this.chatboxController.editor.chain().focus();
    if (clearExisting) {
      chain.clearContent();
    }
    chain.insertContent(content).run();

    return true;
  }

  /**
   * Insert plain text at cursor position in chatbox
   */
  insertText(text: string): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }

    if (!text.trim()) {
      return;
    }

    const paragraphs = splitTextToParagraphs(text);
    if (paragraphs.length === 1 && paragraphs[0].content.length > 0) {
      this.chatboxController.editor.chain().focus().insertContent(text).run();
    } else {
      this.chatboxController.editor.chain().focus().insertContent(paragraphs).run();
    }
  }

  clearText(): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }

    this.chatboxController.editor.chain().focus().clearContent().run();
  }

  submit(): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }
    this.chatboxController.send('keyboard');
  }

  submitText(text: string): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }
    if (!text.trim()) return;
    const blocks = splitTextToParagraphs(text) as UserMessageBlock[];
    this.chatboxController.send('keyboard', blocks);
  }

  insertElementMention(params: {
    title: string;
    markdown: string;
    prefixText?: string;
    screenshot?: string;
  }): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }
    const content: { type: string; attrs?: Record<string, unknown>; text?: string }[] = [];
    content.push({
      type: 'mention',
      attrs: {
        text: params.title,
        title: params.title,
        type: 'element',
        selectContent: params.markdown,
      },
    });
    if (params.prefixText) {
      content.push({ type: 'text', text: ' ' + params.prefixText });
    }
    this.chatboxController.editor.chain().focus().insertContent(content).run();
    if (params.screenshot) void this.attachScreenshot(params.screenshot, params.title);
  }

  submitElementMention(params: {
    title: string;
    markdown: string;
    prefixText?: string;
    screenshot?: string;
  }): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }
    if (params.screenshot && !this.chatboxController.validateImageAttachmentCompatibility()) {
      return;
    }
    const inline: UserMessageContent[] = [];
    inline.push({
      type: 'mention',
      subtype: 'element',
      name: params.title,
      selectContent: params.markdown,
    });
    if (params.prefixText) {
      inline.push({ type: 'text', text: ' ' + params.prefixText });
    }
    const blocks: UserMessageBlock[] = [{ type: 'paragraph', content: inline }];
    const images = params.screenshot
      ? [this.buildScreenshotAttachment(params.screenshot, params.title)].filter(
          (x): x is AttachedImage => !!x,
        )
      : undefined;
    this.chatboxController.send('keyboard', blocks, images);
  }

  private buildScreenshotAttachment(dataUrl: string, title: string): AttachedImage | null {
    try {
      const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
      if (!match) return null;
      const mime = match[1];
      const bytes = atob(match[2]);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      const ext = mime.split('/')[1] || 'png';
      const file = new File([arr], `element_${title.replace(/[^\w-]/g, '_')}.${ext}`, {
        type: mime,
      });
      return {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        urlPath: undefined,
        file,
        size: file.size,
        type: file.type,
      };
    } catch (err) {
      console.warn('[AddToChatService] Failed to build screenshot attachment', err);
      return null;
    }
  }

  private async attachScreenshot(dataUrl: string, title: string): Promise<void> {
    if (!this.chatboxController) return;
    const attachment = this.buildScreenshotAttachment(dataUrl, title);
    if (!attachment || !attachment.file) return;
    await this.chatboxController.handleImageAttachments([attachment.file]);
  }

  insertPlanMention(params: {
    planId: string;
    title: string;
    sessionId: string;
    path?: string;
    startPos?: number;
    endPos?: number;
    startLine?: number;
    endLine?: number;
    selectContent?: string;
  }): void {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return;
    }

    const {
      planId,
      title,
      sessionId,
      path,
      startPos = 0,
      endPos = 0,
      startLine = 0,
      endLine = 0,
      selectContent = '',
    } = params;
    if (!planId || !title) {
      return;
    }

    const content: { type: string; attrs?: Record<string, unknown>; text?: string }[] = [
      {
        type: 'mention',
        attrs: {
          text: title,
          title,
          type: 'plan',
          planId,
          sessionId,
          path,
          startPos,
          endPos,
          startLine,
          endLine,
          selectContent,
        },
      },
      {
        type: 'text',
        text: ' ',
      },
    ];

    this.chatboxController.editor.chain().focus().insertContent(content).run();
  }

  insertPlanMentionToNewTask(params: {
    planId: string;
    title: string;
    sessionId: string;
    path?: string;
    startPos?: number;
    endPos?: number;
    startLine?: number;
    endLine?: number;
    selectContent?: string;
  }): UserMessageBlock[] {
    const {
      planId,
      title,
      sessionId,
      path,
      startPos = 0,
      endPos = 0,
      startLine = 0,
      endLine = 0,
      selectContent = '',
    } = params;
    if (!planId || !title) {
      return [];
    }

    return [
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            subtype: 'plan',
            planId,
            sessionId,
            name: title,
            path,
            startPos,
            endPos,
            startLine,
            endLine,
            selectContent,
          },
          {
            type: 'text',
            text: ' ',
          },
        ],
      },
    ];
  }

  insertSkillMention(params: SkillMentionParams): boolean {
    const inserted = insertSkillMentionToChatbox(this.chatboxController, params);
    if (!inserted) {
      console.warn('[AddToChatService] Chatbox not registered');
    }
    return inserted;
  }

  /**
   * Insert an image annotation mention into chatbox.
   * Displays as a tag with LassoSelect icon, filename, and count badge.
   */
  insertImageAnnotation(params: {
    imagePath: string;
    maskPath: string;
    comment: string;
    imagePreviewUrl?: string;
    maskPreviewUrl?: string;
  }): boolean {
    if (!this.chatboxController || !this.isEditorReady(this.chatboxController)) {
      console.warn('[AddToChatService] Chatbox not registered or editor not ready');
      return false;
    }

    const content: { type: string; attrs?: Record<string, unknown>; text?: string }[] = [
      {
        type: 'mention',
        attrs: {
          text: params.imagePath,
          title: 'image',
          type: 'image-annotation',
          imagePath: params.imagePath,
          maskPath: params.maskPath,
          selectContent: params.comment,
          imagePreviewUrl: params.imagePreviewUrl,
          maskPreviewUrl: params.maskPreviewUrl,
        },
      },
      {
        type: 'text',
        text: ' ' + params.comment,
      },
    ];

    this.chatboxController.editor.chain().focus().insertContent(content).run();
    return true;
  }
}
