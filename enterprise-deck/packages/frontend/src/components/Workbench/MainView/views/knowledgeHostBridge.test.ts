import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES } from '../../../../services/i18n/locales';
import {
  buildKnowledgeHostPreferences,
  buildKnowledgePreferencesMessage,
  buildKnowledgeSelectionResultMessage,
  canInsertKnowledgeSelectionInPlace,
  insertKnowledgeSelectionOnce,
  navigateToKnowledgeSelectionTarget,
  readKnowledgeGuestWebviewMessage,
  resolveKnowledgeEmbedUrl,
  resolveKnowledgeReadEmbedUrl,
  resolveKnowledgeSelectionOriginRoute,
  sendKnowledgePreferencesToReadyWebview,
  shouldWaitForKnowledgeChatboxBinding,
} from './knowledgeHostBridge';

const knowledgeReference = {
  version: 1 as const,
  libraryId: `klib_${'a'.repeat(32)}`,
  libraryKind: 'shared' as const,
  pageId: `kpage_${'b'.repeat(32)}`,
  title: 'Launch plan',
  contentType: 'document' as const,
  source: 'draft' as const,
  pageRevision: 3,
  draftRevision: 7,
  contentSha256: 'c'.repeat(64),
  anchor: { kind: 'document_blocks' as const, blockIds: ['block-1'] },
  quote: 'Selected launch criteria',
  deepLink: 'https://knowledge.example.test/?page=one&block=block-1',
};

describe('knowledgeHostBridge', () => {
  it('keeps the Knowledge guest bridge connected to the main Agent conversation', () => {
    const viewSource = readFileSync(
      resolve('src/components/Workbench/MainView/views/KnowledgeBasesView.tsx'),
      'utf8',
    );
    const bridgeSource = readFileSync(
      resolve('src/components/Workbench/MainView/views/useKnowledgeWebviewBridge.ts'),
      'utf8',
    );
    expect(bridgeSource).toContain("webview.addEventListener('ipc-message', handleAddSelection)");
    expect(bridgeSource).toContain('insertKnowledgeSelectionOnce(');
    expect(bridgeSource).toContain('navigateToKnowledgeSelectionTarget(');
    expect(bridgeSource).toContain("model.openDetail('extension-knowledge'");
    expect(bridgeSource).toContain('insertKnowledgeMentionWhenReady');
    expect(viewSource).not.toContain('KnowledgeConversationDock');
  });

  it('maps all twelve Deck locales and Arabic direction into versioned preference envelopes', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(12);
    for (const [index, { code }] of SUPPORTED_LOCALES.entries()) {
      const preferences = buildKnowledgeHostPreferences(index % 2 === 0 ? 'light' : 'dark', code);
      expect(preferences).toEqual({
        version: 1,
        theme: index % 2 === 0 ? 'light' : 'dark',
        locale: code,
        direction: code === 'ar' ? 'rtl' : 'ltr',
      });
      expect(buildKnowledgePreferencesMessage(preferences)).toEqual({
        channel: 'verdent:knowledge:host',
        version: 1,
        type: 'preferences',
        preferences,
      });
    }
  });

  it('forces the right-side Knowledge document into read mode', () => {
    expect(
      resolveKnowledgeReadEmbedUrl(
        'https://knowledge.example.test',
        'https://knowledge.example.test/?knowledge_library=klib_one&knowledge_kind=personal&knowledge_page=kpage_one&knowledge_mode=edit',
      ),
    ).toBe(
      'https://knowledge.example.test/?knowledge_library=klib_one&knowledge_kind=personal&knowledge_page=kpage_one&knowledge_mode=read&embed=deck&deck_surface=reader',
    );
  });

  it('falls back to English for a locale outside the Deck catalog', () => {
    expect(buildKnowledgeHostPreferences('light', 'nl')).toMatchObject({
      locale: 'en',
      direction: 'ltr',
    });
  });

  it('reuses a mounted origin chatbox and waits only when the target is not mounted', () => {
    for (const kind of ['manager-session', 'project-task', 'new-task']) {
      expect(shouldWaitForKnowledgeChatboxBinding({ kind }, true)).toBe(false);
      expect(shouldWaitForKnowledgeChatboxBinding({ kind }, false)).toBe(true);
    }
    expect(shouldWaitForKnowledgeChatboxBinding(null, true)).toBe(true);
    expect(shouldWaitForKnowledgeChatboxBinding({ kind: 'skills' }, true)).toBe(true);
  });

  it('inserts from the right-side reader without reopening the current conversation or detail', () => {
    for (const kind of ['manager-session', 'project-task', 'new-task']) {
      expect(canInsertKnowledgeSelectionInPlace({ kind }, true)).toBe(true);
      expect(canInsertKnowledgeSelectionInPlace({ kind }, false)).toBe(false);
    }
    expect(canInsertKnowledgeSelectionInPlace({ kind: 'knowledge-bases' }, true)).toBe(false);
  });

  it('uses the visible conversation for a reader selection and the previous conversation for the full Knowledge surface', () => {
    const newTask = { kind: 'new-task' as const, projectId: 42 };
    const knowledge = { kind: 'knowledge-bases' as const };

    expect(resolveKnowledgeSelectionOriginRoute(newTask, knowledge)).toBe(newTask);
    expect(resolveKnowledgeSelectionOriginRoute(knowledge, newTask)).toBe(newTask);
    expect(
      resolveKnowledgeSelectionOriginRoute(
        { kind: 'skills' },
        { kind: 'enterprise' },
      ),
    ).toBeNull();
  });

  it('returns an added selection to its source-qualified project task', () => {
    const openMain = vi.fn();
    const openProjectTaskRoute = vi.fn(() => true);
    const route = {
      kind: 'project-task' as const,
      projectId: 42,
      projectSource: 'local' as const,
      taskId: 'task-1',
      workspaceId: 'workspace-1',
    };

    expect(
      navigateToKnowledgeSelectionTarget(
        { openMain, openProjectTaskRoute },
        route,
        false,
      ),
    ).toEqual({ waitForNewBinding: true });
    expect(openProjectTaskRoute).toHaveBeenCalledWith({
      projectId: 42,
      projectSource: 'local',
      taskId: 'task-1',
      workspaceId: 'workspace-1',
      pendingMessage: undefined,
      pendingImagesCount: undefined,
    });
    expect(openMain).not.toHaveBeenCalled();
  });

  it('returns an added selection to the manager conversation that opened Knowledge', () => {
    const openMain = vi.fn();
    const openProjectTaskRoute = vi.fn(() => false);

    expect(
      navigateToKnowledgeSelectionTarget(
        { openMain, openProjectTaskRoute },
        {
          kind: 'manager-session',
          id: 'manager-1',
          messageId: 'message-1',
          channelId: 'channel-1',
        },
        true,
      ),
    ).toEqual({ waitForNewBinding: false });
    expect(openMain).toHaveBeenCalledWith('manager-session', {
      id: 'manager-1',
      messageId: 'message-1',
      channelId: 'channel-1',
    });
    expect(openProjectTaskRoute).not.toHaveBeenCalled();
  });

  it('keeps the project scope when the original task no longer exists', () => {
    const openMain = vi.fn();
    const openProjectTaskRoute = vi.fn(() => false);

    navigateToKnowledgeSelectionTarget(
      { openMain, openProjectTaskRoute },
      {
        kind: 'project-task',
        projectId: 42,
        projectSource: 'local',
        taskId: 'deleted-task',
        workspaceId: 'workspace-1',
      },
      false,
    );

    expect(openMain).toHaveBeenCalledWith('new-task', {
      projectId: 42,
      projectSource: 'local',
      workspaceId: 'workspace-1',
    });
  });

  it('reuses the first insertion result for a duplicate selection request ID', async () => {
    const handledRequests = new Map<string, Promise<boolean>>();
    let resolveInsertion: ((inserted: boolean) => void) | undefined;
    const pendingInsertion = new Promise<boolean>(resolve => {
      resolveInsertion = resolve;
    });
    const insert = vi.fn(() => pendingInsertion);

    const first = insertKnowledgeSelectionOnce(
      handledRequests,
      'selection:duplicate',
      knowledgeReference,
      insert,
    );
    const duplicate = insertKnowledgeSelectionOnce(
      handledRequests,
      'selection:duplicate',
      { ...knowledgeReference, quote: 'A replay must not replace the original request' },
      insert,
    );

    expect(first).toBe(duplicate);
    expect(insert).toHaveBeenCalledOnce();
    expect(insert).toHaveBeenCalledWith(knowledgeReference);
    resolveInsertion?.(true);
    await expect(Promise.all([first, duplicate])).resolves.toEqual([true, true]);
  });

  it('replays current preferences immediately when a retained webview is already ready', () => {
    const send = vi.fn();
    const preferences = buildKnowledgeHostPreferences('light', 'en');

    expect(
      sendKnowledgePreferencesToReadyWebview(
        { isLoading: () => false, send } as unknown as Electron.WebviewTag,
        preferences,
      ),
    ).toBe(true);
    expect(send).toHaveBeenCalledWith(
      'verdent:knowledge:host',
      buildKnowledgePreferencesMessage(preferences),
    );

    send.mockClear();
    expect(
      sendKnowledgePreferencesToReadyWebview(
        { isLoading: () => true, send } as unknown as Electron.WebviewTag,
        preferences,
      ),
    ).toBe(false);
    expect(send).not.toHaveBeenCalled();

    expect(
      sendKnowledgePreferencesToReadyWebview(
        {
          isLoading: () => {
            throw new Error('webview is not attached');
          },
          send,
        } as unknown as Electron.WebviewTag,
        preferences,
      ),
    ).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps same-origin Knowledge deep links and rejects cross-origin links', () => {
    expect(
      resolveKnowledgeEmbedUrl(
        'https://knowledge.example.test',
        'https://knowledge.example.test/pages/one?block=block-1',
      ),
    ).toBe('https://knowledge.example.test/pages/one?block=block-1&embed=deck');
    expect(
      resolveKnowledgeEmbedUrl(
        'https://knowledge.example.test',
        'https://attacker.example.test/steal',
      ),
    ).toBe('https://knowledge.example.test/?embed=deck');
  });

  it('builds a correlated structured operation result', () => {
    expect(
      buildKnowledgeSelectionResultMessage({
        version: 1,
        requestId: 'request-1',
        ok: true,
        message: 'Added',
      }),
    ).toEqual({
      channel: 'verdent:knowledge:host',
      version: 1,
      type: 'add-selection-result',
      result: {
        version: 1,
        requestId: 'request-1',
        ok: true,
        message: 'Added',
      },
    });
  });

  it('accepts messages only from the bound webview, exact channel, and bounded schema', () => {
    const webview = new EventTarget();
    const message = {
      channel: 'verdent:knowledge:guest',
      version: 1,
      type: 'add-selection',
      request: {
        version: 1,
        requestId: 'request-1',
        reference: {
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
        },
      },
    };
    const event = {
      currentTarget: webview,
      channel: 'verdent:knowledge:guest',
      args: [message],
    };

    expect(readKnowledgeGuestWebviewMessage(event, webview)).not.toBeNull();
    expect(readKnowledgeGuestWebviewMessage(event, new EventTarget())).toBeNull();
    expect(
      readKnowledgeGuestWebviewMessage({ ...event, channel: 'verdent:ipc' }, webview),
    ).toBeNull();
    expect(
      readKnowledgeGuestWebviewMessage(
        {
          ...event,
          args: [
            {
              ...message,
              request: {
                ...message.request,
                reference: { ...message.request.reference, quote: 'x'.repeat(16_385) },
              },
            },
          ],
        },
        webview,
      ),
    ).toBeNull();

    const sanitized = readKnowledgeGuestWebviewMessage(
      {
        ...event,
        args: [
          {
            ...message,
            request: {
              ...message.request,
              reference: {
                ...message.request.reference,
                accessToken: 'must-not-cross-renderer',
                workspaceId: 'must-not-cross-renderer',
              },
            },
          },
        ],
      },
      webview,
    );
    expect(sanitized?.request.reference).not.toHaveProperty('accessToken');
    expect(sanitized?.request.reference).not.toHaveProperty('workspaceId');
  });
});

