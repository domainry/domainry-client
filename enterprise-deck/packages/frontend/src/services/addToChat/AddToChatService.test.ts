import { describe, expect, it, vi } from 'vitest';
import type { ChatboxController } from '../../components/Chatbox/ChatboxController';
import type { KnowledgeSelectionReference } from '@verdent/shared';
import { AddToChatService, AddToChatTarget } from './AddToChatService';

/**
 * Build a minimal ChatboxController stub whose editor is "ready" (not
 * destroyed, has a view) and records inserted content so we can assert
 * whether insertText actually reached this controller.
 */
function createControllerStub() {
  const insertedTexts: string[] = [];
  const validateImageAttachmentCompatibility = vi.fn(() => true);
  const handleImageAttachments = vi.fn(async () => undefined);
  const handleFilesSelected = vi.fn(async () => undefined);
  const send = vi.fn();
  const chain = {
    focus: () => chain,
    insertContent: (content: unknown) => {
      if (typeof content === 'string') {
        insertedTexts.push(content);
      } else {
        insertedTexts.push(JSON.stringify(content));
      }
      return chain;
    },
    clearContent: () => chain,
    run: () => true,
  };
  const controller = {
    editor: {
      isDestroyed: false,
      view: {},
      chain: () => chain,
    },
    validateImageAttachmentCompatibility,
    handleImageAttachments,
    send,
    imageAttachmentController: {
      handleFilesSelected,
    },
  } as unknown as ChatboxController;
  return {
    controller,
    insertedTexts,
    validateImageAttachmentCompatibility,
    handleImageAttachments,
    handleFilesSelected,
    send,
  };
}

const knowledgeReference: KnowledgeSelectionReference = {
  version: 1,
  libraryId: `klib_${'a'.repeat(32)}`,
  libraryKind: 'shared',
  pageId: `kpage_${'b'.repeat(32)}`,
  title: 'Launch plan',
  contentType: 'document',
  source: 'draft',
  pageRevision: 3,
  draftRevision: 7,
  contentSha256: 'c'.repeat(64),
  anchor: { kind: 'document_blocks', blockIds: ['block-1'] },
  quote: 'Selected launch criteria',
  deepLink: 'https://knowledge.example.test/?page=one&block=block-1',
};

describe('AddToChatService register/unregister token safety', () => {
  it('keeps the newly registered chatbox when the old one unregisters after switch', () => {
    const service = new AddToChatService();
    const { controller: a } = createControllerStub();
    const { controller: b, insertedTexts: bInserted } = createControllerStub();

    // Simulate a view switch where the new panel's mount effect runs before
    // the old panel's cleanup: register(A) -> register(B) -> unregister(A).
    service.bindChatbox(AddToChatTarget.Main, a);
    service.bindChatbox(AddToChatTarget.Main, b);
    service.unbindChatbox(AddToChatTarget.Main, a);

    // B must still be the active chatbox; Add-to-Chat should reach B.
    expect(service.hasChatbox()).toBe(true);
    service.insertText('hello');
    expect(bInserted).toContain('hello');
  });

  it('clears the controller when the matching one unregisters', () => {
    const service = new AddToChatService();
    const { controller: a } = createControllerStub();

    service.bindChatbox(AddToChatTarget.Main, a);
    service.unbindChatbox(AddToChatTarget.Main, a);

    expect(service.hasChatbox()).toBe(false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    service.insertText('hello');
    // No chatbox registered -> insertText is a no-op that warns.
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps the newly registered reply chatbox when the old one unregisters', () => {
    const service = new AddToChatService();
    const { controller: a } = createControllerStub();
    const { controller: b, insertedTexts: bInserted } = createControllerStub();

    service.bindChatbox(AddToChatTarget.Reply, a);
    service.bindChatbox(AddToChatTarget.Reply, b);
    service.unbindChatbox(AddToChatTarget.Reply, a);

    expect(service.insertTextInReply('reply')).toBe(true);
    expect(bInserted).toContain('reply');
  });

  it('still clears unconditionally when called without a token (backward compat)', () => {
    const service = new AddToChatService();
    const { controller: a } = createControllerStub();

    service.bindChatbox(AddToChatTarget.Main, a);
    service.unbindChatbox(AddToChatTarget.Main);

    expect(service.hasChatbox()).toBe(false);
  });

  it('routes browser screenshots through the chatbox image compatibility guard', async () => {
    const service = new AddToChatService();
    const { controller, handleImageAttachments, handleFilesSelected } = createControllerStub();
    service.bindChatbox(AddToChatTarget.Main, controller);

    service.insertElementMention({
      title: 'Button',
      markdown: '<button>Save</button>',
      screenshot: 'data:image/png;base64,aW1hZ2U=',
    });

    await vi.waitFor(() => expect(handleImageAttachments).toHaveBeenCalledOnce());
    expect(handleFilesSelected).not.toHaveBeenCalled();
  });

  it('blocks immediate browser submission when the selected model rejects screenshots', () => {
    const service = new AddToChatService();
    const { controller, validateImageAttachmentCompatibility, send } = createControllerStub();
    validateImageAttachmentCompatibility.mockReturnValue(false);
    service.bindChatbox(AddToChatTarget.Main, controller);

    service.submitElementMention({
      title: 'Button',
      markdown: '<button>Save</button>',
      screenshot: 'data:image/png;base64,aW1hZ2U=',
    });

    expect(validateImageAttachmentCompatibility).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it('inserts a structured Knowledge mention into an already mounted chatbox', async () => {
    const service = new AddToChatService();
    const { controller, insertedTexts } = createControllerStub();
    service.bindChatbox(AddToChatTarget.Main, controller);

    await expect(service.insertKnowledgeMentionWhenReady(knowledgeReference)).resolves.toBe(true);
    const inserted = insertedTexts.join('');
    expect(inserted).toContain('"type":"knowledge"');
    expect(inserted).toContain('"knowledgeReference"');
    expect(inserted).toContain('Selected launch criteria');
  });

  it('waits for a newer controller binding before inserting into New Task', async () => {
    const service = new AddToChatService();
    const { controller: staleController, insertedTexts: staleInserted } = createControllerStub();
    const { controller: newTaskController, insertedTexts: newTaskInserted } =
      createControllerStub();
    service.bindChatbox(AddToChatTarget.Main, staleController);
    const bindingRevision = service.getMainBindingRevision();

    const insertion = service.insertKnowledgeMentionWhenReady(knowledgeReference, {
      afterBindingRevision: bindingRevision,
      timeoutMs: 1_000,
    });
    await Promise.resolve();
    expect(staleInserted).toEqual([]);

    service.bindChatbox(AddToChatTarget.Main, newTaskController);
    await expect(insertion).resolves.toBe(true);
    expect(staleInserted).toEqual([]);
    expect(newTaskInserted.join('')).toContain('"type":"knowledge"');
  });

  it('rejects an invalid Knowledge reference without touching the editor', async () => {
    const service = new AddToChatService();
    const { controller, insertedTexts } = createControllerStub();
    service.bindChatbox(AddToChatTarget.Main, controller);

    await expect(
      service.insertKnowledgeMentionWhenReady({
        ...knowledgeReference,
        pageId: 'invalid',
      }),
    ).resolves.toBe(false);
    expect(insertedTexts).toEqual([]);
  });
});
