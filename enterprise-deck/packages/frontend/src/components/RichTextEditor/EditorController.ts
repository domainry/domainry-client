import { Editor, type Extensions, type JSONContent } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { Placeholder, UndoRedo } from '@tiptap/extensions';
import { DOMSerializer } from '@tiptap/pm/model';
import type {
  UserCommandMessageContent,
  UserDisplayLabelMessageContent,
  UserMentionFileContent,
  UserMentionKnowledgeContent,
  UserMentionKnowledgeScopeContent,
  UserMentionMessageContent,
  UserMentionProjectContent,
  UserMentionTaskContent,
  UserMentionTerminalContent,
  UserMessageBlock,
  UserMessageBody,
  UserMessageContent,
  UserTextMessageContent,
} from '@verdent/shared';
import { nanoid } from 'nanoid';
import './types/editor';

import { DisplayLabelExtension } from './DisplayLabel/DisplayLabelExtension';
import {
  ImageAttachmentController,
  ImageAttachmentExtension,
  type ImageRestoreTransport,
} from './ImageAttachment';
import {
  setImageClipboardBuffer,
  wrapHtmlWithImageToken,
} from './ImageAttachment/imageClipboardBuffer';
import { InlinePlaceholderExtension } from './InlinePlaceholder/InlinePlaceholderExtension';
import { KeyboardShortcutExtension } from './KeyboardShortcutExtension';
import type { MentionContext } from './MentionCommand/MentionContext';
import type { MentionNodeAttrs } from './MentionCommand/MentionElement';
import { MentionExtension } from './MentionCommand/MentionExtension';
import { MentionHintExtension } from './MentionCommand/MentionHintExtension';
import {
  decodeKnowledgeReference,
  decodeKnowledgeScopeReference,
  encodeKnowledgeReference,
  encodeKnowledgeScopeReference,
} from './MentionCommand/knowledgeMention';
import {
  MessageLinkExtension,
  type MessageLinkLeadingIcon,
  markAllMessageLinksConfirmed,
  stripMessageLinkConfirmationMarks,
} from './MessageLinkExtension';
import { normalizeUserMessageBlocksForDoc } from './normalizeUserMessageBlocksForDoc';
import { SlashExtension } from './SlashCommand';
import { SmartPaste } from './SmartPaste';
import { StripNonImageMediaOnPaste } from './StripNonImageMediaOnPaste';

export interface EditorControllerOptions {
  readonly: boolean;
  projectId?: number;
  imageRestoreTransport?: ImageRestoreTransport;
  useMessage?: UserMessageBody;
  placeholder?: () => string;
  onSend?: () => void;
  onSteer?: () => void;
  enterMode?: 'send' | 'newline';
  onHistoryPrev?: () => void;
  onHistoryNext?: () => void;
  isHistoryNavigating?: () => boolean;
  imageAttachmentHandler?: (files: File[]) => Promise<void>;
  skipGifCompression?: boolean;
  messageLinkLeadingIcon?: MessageLinkLeadingIcon;
  onOpenMessageLink?: (href: string) => void;
  extensions: {
    slashCommand:
      | false
      | {
          enable: true;
          getProjectCommandsDir: () => string;
          getProjectId?: () => number | undefined;
          getManagerMode?: () => boolean;
          getCliAgent?: () => string | undefined;
        };
    mention: false | { enable: true; context: MentionContext };
  };
}

export class EditorController {
  imageAttachmentController: ImageAttachmentController;

  editor: Editor;

  private readonly displayLabelRemoveHandlers = new Set<(id: string) => void>();

  get isEmpty() {
    return this.editor.isEmpty && this.imageAttachmentController.isEmpty;
  }

  private get messageLinkLeadingIcon(): MessageLinkLeadingIcon {
    return this.options.messageLinkLeadingIcon ?? 'globe';
  }

  constructor(private readonly options: EditorControllerOptions) {
    this.imageAttachmentController = new ImageAttachmentController({
      skipGifCompression: options.skipGifCompression ?? false,
      restoreTransport: options.imageRestoreTransport,
    });
    this.editor = new Editor({
      extensions: this.getExtensions(),
      content: this.options.useMessage
        ? this.userMessageBodyToDoc(this.options.useMessage.content)
        : '',
      autofocus: 'end',
      editable: !this.options.readonly,
      editorProps: {
        attributes: {
          spellcheck: 'false',
        },
        clipboardTextSerializer: slice => {
          const parts: string[] = [];
          slice.content.forEach(node => {
            parts.push(node.textContent);
          });
          return parts.join('\n');
        },
      },
    });
    if (options.useMessage) {
      this.restoreImagesFromUserMessage(options.useMessage.content, options.projectId);
    }
  }

  getUserMessageContent() {
    return this.docToUserMessageBody(this.editor.getJSON());
  }

  getExtensions() {
    const extensions: Extensions = [
      Document,
      Text,
      Paragraph,
      DisplayLabelExtension.configure({
        onRemove: id => {
          for (const handler of this.displayLabelRemoveHandlers) {
            handler(id);
          }
        },
      }),
      InlinePlaceholderExtension.configure({
        onSend: () => this.options.onSend?.(),
      }),
      MessageLinkExtension.configure({
        leadingIcon: this.messageLinkLeadingIcon,
        onOpen: this.options.onOpenMessageLink ?? null,
        showOpenShortcutHint: !this.options.readonly,
      }),
    ];

    if (
      this.options.extensions?.slashCommand !== false &&
      this.options.extensions?.slashCommand?.enable
    ) {
      extensions.push(
        SlashExtension.configure({
          getProjectCommandsDir: this.options.extensions?.slashCommand?.getProjectCommandsDir,
          getProjectId: this.options.extensions?.slashCommand?.getProjectId,
          getManagerMode: this.options.extensions?.slashCommand?.getManagerMode,
          getCliAgent: this.options.extensions?.slashCommand?.getCliAgent,
        }),
      );
    }
    const mentionExtensionOption = this.options.extensions?.mention;
    if (mentionExtensionOption !== false && mentionExtensionOption?.enable) {
      extensions.push(
        MentionExtension.configure({
          context: mentionExtensionOption.context,
        }),
      );
    }

    if (!this.options.readonly) {
      extensions.push(
        UndoRedo,
        ImageAttachmentExtension.configure({
          controller: this.imageAttachmentController,
          onImagesSelected: this.options.imageAttachmentHandler,
        }),
        StripNonImageMediaOnPaste,
        SmartPaste,
        KeyboardShortcutExtension.configure({
          onSend: () => this.options.onSend?.(),
          onSteer: () => this.options.onSteer?.(),
          enterMode: this.options.enterMode ?? 'send',
          onHistoryPrev: this.options.onHistoryPrev,
          onHistoryNext: this.options.onHistoryNext,
          isHistoryNavigating: this.options.isHistoryNavigating,
          removeLastImageAttachment: () =>
            this.imageAttachmentController.removeLastImageAttachment(),
          restoreLastRemovedImageAttachment: () =>
            this.imageAttachmentController.restoreLastRemovedImage(),
        }),
        Placeholder.configure({
          // Hide the placeholder once an image attachment exists, even if the
          // text editor itself is still empty — otherwise the placeholder text
          // overlaps the image preview (e.g. Feedback popover).
          placeholder: () =>
            this.imageAttachmentController.isEmpty ? (this.options?.placeholder?.() ?? '') : '',
        }),
        MentionHintExtension,
      );
    }
    return extensions;
  }

  setUserMessage(blocks: UserMessageBlock[]) {
    this.editor.commands.setContent(this.userMessageBodyToDoc(blocks));
    if (this.messageLinkLeadingIcon === 'globe') {
      this.editor.view.dispatch(markAllMessageLinksConfirmed(this.editor.state.tr));
    }
  }

  insertInlinePlaceholder(placeholder: string, value = '', autoFocus = false) {
    return this.editor
      .chain()
      .focus()
      .insertContent({
        type: 'inlinePlaceholder',
        attrs: { placeholder, value, autoFocus },
      })
      .run();
  }

  insertDisplayLabel(id: string, label: string, icon: string) {
    return this.editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'displayLabel',
          attrs: { id, label, icon },
        },
        {
          type: 'text',
          text: ' ',
        },
      ])
      .run();
  }

  setDisplayLabel(
    id: string,
    label: string,
    icon: string,
    content: JSONContent[] = [],
    placeholder = '',
    message = '',
    cursorPosition: 'document-start' | 'end' = 'document-start',
  ) {
    const chain = this.editor
      .chain()
      .clearContent()
      .insertContent([
        {
          type: 'displayLabel',
          attrs: { id, label, icon, placeholder, message },
        },
        {
          type: 'text',
          text: ' ',
        },
        ...content,
      ]);

    if (cursorPosition === 'end') {
      return chain.focus('end').run();
    }

    return chain.setTextSelection(1).focus().run();
  }

  addDisplayLabelRemoveHandler(handler: (id: string) => void) {
    this.displayLabelRemoveHandlers.add(handler);
    return () => {
      this.displayLabelRemoveHandlers.delete(handler);
    };
  }

  docToUserMessageBody(doc: JSONContent): UserMessageBlock[] {
    if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) {
      return [];
    }

    return doc.content
      .filter(node => node.type === 'paragraph')
      .map<UserMessageBlock>(para => {
        const blockContent: UserMessageContent[] = (para.content ?? []).flatMap(child => {
          switch (child.type) {
            case 'text': {
              const text = child.text ?? '';
              if (text.length === 0) {
                return [];
              }
              return {
                type: 'text',
                text,
              } as UserTextMessageContent;
            }

            case 'mention':
              return this.getMentionMessageContent(child);

            case 'command': {
              const commandName = child.attrs?.title ?? '';
              const content =
                commandName === 'schedule'
                  ? (para.content ?? [])
                      .filter(c => c.type === 'text')
                      .map(c => c.text ?? '')
                      .join('')
                      .trim()
                  : '';
              return {
                type: 'command',
                command: commandName,
                content,
              } as UserCommandMessageContent;
            }

            case 'inlinePlaceholder': {
              const value = child.attrs?.value;
              if (typeof value !== 'string' || value.length === 0) {
                return [];
              }
              return {
                type: 'text',
                text: value,
              } as UserTextMessageContent;
            }

            case 'displayLabel': {
              const { icon, id, label, message } = child.attrs ?? {};
              if (typeof id !== 'string' || typeof label !== 'string' || typeof icon !== 'string') {
                return [];
              }
              return {
                type: 'display_label',
                id,
                label,
                icon,
                ...(typeof message === 'string' && message.length > 0 ? { message } : {}),
              } as UserDisplayLabelMessageContent;
            }

            default:
              return [];
          }
        });

        return { type: 'paragraph', content: blockContent };
      });
  }

  userMessageBodyToDoc(blocks: UserMessageBlock[]): JSONContent {
    const blocksWithoutImages = normalizeUserMessageBlocksForDoc(blocks);

    if (blocksWithoutImages.length === 0) {
      return { type: 'doc', content: [{ type: 'paragraph' }] };
    }

    const docContent: JSONContent[] = blocksWithoutImages.map(block => ({
      type: 'paragraph',
      content: block.content
        .map(node => {
          switch (node.type) {
            case 'text':
              return { type: 'text', text: node.text } as JSONContent;

            case 'mention':
              return {
                type: 'mention',
                attrs: this.getMentionAttrs(node),
              } as JSONContent;

            case 'command':
              return {
                type: 'command',
                attrs: { title: node.command },
              };
            case 'display_label':
              return {
                type: 'displayLabel',
                attrs: {
                  id: node.id,
                  label: node.label,
                  icon: node.icon,
                  message: node.message ?? '',
                },
              };
            default:
              return undefined;
          }
        })
        .filter((item): item is JSONContent => item !== undefined),
    }));

    return { type: 'doc', content: docContent };
  }

  destroy() {
    this.editor.destroy();
  }

  async copyToClipboard(): Promise<void> {
    const fullDocumentSlice = this.editor.state.doc.slice(
      0,
      this.editor.state.doc.content.size,
    );
    const clipboardSlice = stripMessageLinkConfirmationMarks(fullDocumentSlice);
    const htmlContainer = document.createElement('div');
    htmlContainer.append(
      DOMSerializer.fromSchema(this.editor.schema).serializeFragment(
        clipboardSlice.content,
      ),
    );
    const html = htmlContainer.innerHTML;
    const plainText = this.editor.getText({ blockSeparator: '\n' });
    const images = this.imageAttachmentController
      .getAttachedImages()
      .filter((img): img is typeof img & { file: File } => !!img.file);

    let htmlForClipboard = html;

    if (images.length > 0) {
      // The OS clipboard can only carry a single native image representation,
      // so it cannot round-trip multiple images. We buffer all File objects in
      // the app and embed a matching token inside the copied text/html (via a
      // data attribute that survives the clipboard sanitizer). The paste
      // handler reads the token back and restores every buffered image.
      const token = setImageClipboardBuffer(images.map(img => img.file));
      htmlForClipboard = wrapHtmlWithImageToken(html, token);
    }

    const itemPayload: Record<string, Blob> = {
      'text/html': new Blob([htmlForClipboard], { type: 'text/html' }),
      'text/plain': new Blob([plainText], { type: 'text/plain' }),
    };

    // Also attach the first image as a native image/* blob so pasting into
    // external apps still yields at least one image.
    if (images.length > 0) {
      const file = images[0].file;
      const mime = file.type && file.type.startsWith('image/') ? file.type : 'image/png';
      itemPayload[mime] = mime === file.type ? file : new Blob([file], { type: mime });
    }

    try {
      await navigator.clipboard.write([new ClipboardItem(itemPayload)]);
    } catch {
      // Some image MIME types (e.g. image/gif) are rejected by Chromium's
      // clipboard write. Retry without the native image blob; the embedded
      // token still lets the paste handler restore every image, and the text
      // (plus any inline mentions) is preserved.
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([htmlForClipboard], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
        }),
      ]);
    }
  }

  private getMentionMessageContent(child: JSONContent) {
    const attrs = child.attrs as MentionNodeAttrs;
    if (!attrs.type || attrs.type === 'fs') {
      return {
        type: 'mention',
        subtype: 'fs',
        path: attrs.text,
        name: attrs.title,
        color: attrs.color,
        isDirectory: attrs.isDirectory,
        startLine: attrs.startLine,
        endLine: attrs.endLine,
        selectContent: attrs.selectContent,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'conflict') {
      return {
        type: 'mention',
        subtype: 'conflict',
        path: attrs.text,
        name: attrs.title,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'task') {
      return {
        type: 'mention',
        subtype: 'session',
        sessionId: attrs.sessionId,
        name: attrs.title,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'plan') {
      return {
        type: 'mention',
        subtype: 'plan',
        planId: attrs.planId ?? '',
        sessionId: attrs.sessionId ?? '',
        name: attrs.title,
        path: attrs.path,
        startPos: attrs.startPos,
        endPos: attrs.endPos,
        startLine: attrs.startLine,
        endLine: attrs.endLine,
        selectContent: attrs.selectContent,
        mtimeMs: attrs.mtimeMs,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'skill') {
      return {
        type: 'mention',
        subtype: 'skill',
        skillId: attrs.skillId ?? '',
        name: attrs.title,
        description: attrs.description,
        scope: attrs.scope,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'terminal') {
      return {
        type: 'mention',
        subtype: 'terminal',
        terminalId: attrs.terminalId ?? attrs.text,
        name: attrs.title,
        selectContent: attrs.selectContent,
      } as UserMentionTerminalContent;
    }
    if (attrs.type === 'project') {
      return {
        type: 'mention',
        subtype: 'project',
        projectId: attrs.projectId ?? attrs.text,
        name: attrs.text,
        workspaceId: attrs.workspaceId,
        workspaceName: attrs.workspaceName,
        projectPath: attrs.projectPath,
        branch: attrs.branch,
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'element') {
      return {
        type: 'mention',
        subtype: 'element',
        name: attrs.title,
        selectContent: attrs.selectContent ?? '',
      } as UserMentionMessageContent;
    }
    if (attrs.type === 'knowledge') {
      const reference = decodeKnowledgeReference(attrs.knowledgeReference);
      if (!reference) return [];
      return {
        type: 'mention',
        subtype: 'knowledge',
        name: reference.title,
        reference,
      } as UserMentionKnowledgeContent;
    }
    if (attrs.type === 'knowledge_scope') {
      const reference = decodeKnowledgeScopeReference(attrs.knowledgeScopeReference);
      if (!reference) return [];
      return {
        type: 'mention',
        subtype: 'knowledge_scope',
        name: attrs.title,
        reference,
      } as UserMentionKnowledgeScopeContent;
    }
    if (attrs.type === 'image-annotation') {
      return {
        type: 'mention',
        subtype: 'image-annotation',
        name: attrs.title,
        imagePath: attrs.imagePath ?? attrs.text,
        maskPath: attrs.maskPath ?? '',
        comment: attrs.selectContent ?? '',
      } as UserMentionMessageContent;
    }
    return {
      type: 'mention',
      subtype: 'subagent',
      name: attrs.title,
      agentType: attrs.agentType,
      color: attrs.color,
      description: attrs.description,
    } as UserMentionMessageContent;
  }

  private getMentionAttrs(content: UserMentionMessageContent) {
    if (!content.subtype || content.subtype === 'fs') {
      const fsContent = content as UserMentionFileContent;
      return {
        text: fsContent.path,
        title: fsContent.name,
        type: 'fs',
        isDirectory: fsContent.isDirectory,
        startLine: fsContent.startLine,
        endLine: fsContent.endLine,
        selectContent: fsContent.selectContent,
      };
    }
    if (content.subtype === 'subagent') {
      const subagentContent = content as Extract<
        UserMentionMessageContent,
        { subtype: 'subagent' }
      >;
      return {
        text: subagentContent.name,
        title: subagentContent.name,
        color: subagentContent.color,
        description: subagentContent.description,
        agentType: subagentContent.agentType,
        type: 'subagent',
      };
    }
    if (content.subtype === 'conflict') {
      const conflictContent = content as Extract<
        UserMentionMessageContent,
        { subtype: 'conflict' }
      >;
      return {
        text: conflictContent.path,
        title: conflictContent.name,
        type: 'conflict',
      };
    }
    if (content.subtype === 'session') {
      const taskContent = content as UserMentionTaskContent;
      return {
        text: taskContent.name,
        title: taskContent.name,
        sessionId: taskContent.sessionId,
        type: 'task',
      };
    }
    if (content.subtype === 'plan') {
      const planContent = content as Extract<UserMentionMessageContent, { subtype: 'plan' }>;
      return {
        text: planContent.name,
        title: planContent.name,
        planId: planContent.planId,
        sessionId: planContent.sessionId,
        path: planContent.path,
        type: 'plan',
        startPos: planContent.startPos,
        endPos: planContent.endPos,
        startLine: planContent.startLine,
        endLine: planContent.endLine,
        selectContent: planContent.selectContent,
        mtimeMs: planContent.mtimeMs,
      };
    }
    if (content.subtype === 'skill') {
      const skillContent = content as Extract<UserMentionMessageContent, { subtype: 'skill' }>;
      return {
        text: skillContent.name,
        title: skillContent.name,
        skillId: skillContent.skillId,
        description: skillContent.description,
        scope: skillContent.scope,
        type: 'skill',
      };
    }
    if (content.subtype === 'terminal') {
      const terminalContent = content as UserMentionTerminalContent;
      return {
        text: terminalContent.terminalId,
        title: terminalContent.name,
        terminalId: terminalContent.terminalId,
        selectContent: terminalContent.selectContent,
        type: 'terminal',
      };
    }
    if (content.subtype === 'project') {
      const projectContent = content as UserMentionProjectContent;
      // Strip accumulated workspace suffixes from legacy corrupted data
      let pureName = projectContent.name;
      if (projectContent.workspaceName) {
        const suffix = ` (${projectContent.workspaceName})`;
        if (pureName.endsWith(suffix)) {
          pureName = pureName.slice(0, -suffix.length);
        }
      }
      const displayName =
        projectContent.workspaceName && projectContent.workspaceName !== 'Base'
          ? `${pureName} (${projectContent.workspaceName})`
          : pureName;
      return {
        text: pureName,
        title: displayName,
        projectId: projectContent.projectId,
        workspaceId: projectContent.workspaceId,
        workspaceName: projectContent.workspaceName,
        projectPath: projectContent.projectPath,
        branch: projectContent.branch,
        type: 'project',
      };
    }
    if (content.subtype === 'element') {
      const elementContent = content as Extract<UserMentionMessageContent, { subtype: 'element' }>;
      return {
        text: elementContent.name,
        title: elementContent.name,
        selectContent: elementContent.selectContent,
        type: 'element',
      };
    }
    if (content.subtype === 'knowledge') {
      return {
        text: content.name,
        title: content.name,
        type: 'knowledge',
        knowledgeReference: encodeKnowledgeReference(content.reference),
      };
    }
    if (content.subtype === 'knowledge_scope') {
      return {
        text: content.reference.pathKey,
        title: content.name,
        type: 'knowledge_scope',
        knowledgeScopeReference: encodeKnowledgeScopeReference(content.reference),
      };
    }
    if (content.subtype === 'image-annotation') {
      const annotationContent = content as Extract<
        UserMentionMessageContent,
        { subtype: 'image-annotation' }
      >;
      return {
        text: annotationContent.imagePath,
        title: annotationContent.name,
        imagePath: annotationContent.imagePath,
        maskPath: annotationContent.maskPath,
        selectContent: annotationContent.comment,
        type: 'image-annotation',
      };
    }
    return {};
  }

  async restoreFromUserMessage(message: UserMessageBody, projectId?: number) {
    this.setUserMessage(message.content);
    await this.restoreImagesFromUserMessage(message.content, projectId);
  }

  private getAttachedImagesFromUserMessage(blocks: UserMessageBlock[]) {
    return blocks.flatMap(i => i.content).filter(content => content.type === 'img');
  }

  private async restoreImagesFromUserMessage(blocks: UserMessageBlock[], projectId?: number) {
    const images = this.getAttachedImagesFromUserMessage(blocks);
    this.imageAttachmentController.clearImages();
    if (images.length === 0) return;
    await this.imageAttachmentController.restoreImagesFromPath(
      images.map(img => ({
        id: nanoid(),
        name: img.alt,
        urlPath: img.path,
        file: undefined,
        size: img.size,
        type: img.mimeType,
      })),
      projectId ?? this.options.projectId,
    );
  }
}
