import { describe, expect, it } from 'vitest';

import {
  KNOWLEDGE_GUEST_TO_HOST_CHANNEL,
  KNOWLEDGE_HOST_PROTOCOL_VERSION,
  KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
  KNOWLEDGE_SELECTION_MAX_BLOCKS,
  parseKnowledgeGuestToHostMessage,
  parseKnowledgeHostPreferences,
  parseKnowledgeHostToGuestMessage,
  parseKnowledgeDocumentPath,
  parseKnowledgeScopeReference,
  parseKnowledgeSelectionReference,
} from './knowledge.js';

const reference = {
  version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
  libraryId: `klib_${'a'.repeat(32)}`,
  libraryKind: 'shared',
  pageId: `kpage_${'b'.repeat(32)}`,
  title: 'Release notes',
  contentType: 'document',
  source: 'draft',
  pageRevision: 7,
  draftRevision: 11,
  contentSha256: 'c'.repeat(64),
  anchor: { kind: 'document_blocks', blockIds: ['block-1', 'block-2'] },
  quote: 'Selected content',
  deepLink: 'https://knowledge.example.test/?knowledge_page=page',
  accessToken: 'must-not-cross-the-host-boundary',
  workspaceId: 'must-not-cross-the-host-boundary',
} as const;

describe('Knowledge host protocol', () => {
  it('sanitizes a valid selection reference and drops credentials', () => {
    const parsed = parseKnowledgeSelectionReference(reference);

    expect(parsed).toMatchObject({
      version: 1,
      libraryId: reference.libraryId,
      pageId: reference.pageId,
      source: 'draft',
      draftRevision: 11,
      anchor: { kind: 'document_blocks', blockIds: ['block-1', 'block-2'] },
    });
    expect(parsed).not.toHaveProperty('accessToken');
    expect(parsed).not.toHaveProperty('workspaceId');
  });

  it('rejects unsupported page types, inconsistent revisions, and oversized anchors', () => {
    expect(parseKnowledgeSelectionReference({ ...reference, contentType: 'spreadsheet' })).toBeNull();
    expect(parseKnowledgeSelectionReference({ ...reference, draftRevision: null })).toBeNull();
    expect(
      parseKnowledgeSelectionReference({
        ...reference,
        anchor: {
          kind: 'document_blocks',
          blockIds: Array.from(
            { length: KNOWLEDGE_SELECTION_MAX_BLOCKS + 1 },
            (_, index) => `block-${index}`,
          ),
        },
      }),
    ).toBeNull();
  });

  it('enforces locale direction and exact bridge channels', () => {
    expect(
      parseKnowledgeHostPreferences({
        version: 1,
        theme: 'dark',
        locale: 'ar',
        direction: 'rtl',
      }),
    ).not.toBeNull();
    expect(
      parseKnowledgeHostPreferences({
        version: 1,
        theme: 'dark',
        locale: 'ar',
        direction: 'ltr',
      }),
    ).toBeNull();

    const request = {
      channel: KNOWLEDGE_GUEST_TO_HOST_CHANNEL,
      version: 1,
      type: 'add-selection',
      request: { version: 1, requestId: 'selection:1', reference },
    };
    expect(parseKnowledgeGuestToHostMessage(request)?.request.reference.pageId).toBe(
      reference.pageId,
    );
    expect(
      parseKnowledgeGuestToHostMessage({
        ...request,
        channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
      }),
    ).toBeNull();
  });

  it('bounds operation result messages', () => {
    expect(
      parseKnowledgeHostToGuestMessage({
        channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
        version: 1,
        type: 'add-selection-result',
        result: {
          version: 1,
          requestId: 'selection:1',
          ok: false,
          message: 'x'.repeat(1_025),
        },
      }),
    ).toBeNull();
  });

  it('validates stable document paths and independent retrieval scopes', () => {
    const path = parseKnowledgeDocumentPath({
      version: 1,
      provider: 'feishu',
      sourceId: 'feishu-main',
      spaceId: 'space-1',
      nodeId: 'doc-2',
      segments: [
        { id: 'folder-1', title: '研发/平台', kind: 'folder' },
        { id: 'doc-2', title: '发布规范', kind: 'document' },
      ],
      pathKey: '/feishu/feishu-main/space-1/folder-1/doc-2',
      displayPath: '/研发／平台/发布规范',
      pathHash: `sha256:${'a'.repeat(64)}`,
      pathVersion: 3,
    });
    expect(path?.segments[0]?.title).toBe('研发/平台');

    expect(
      parseKnowledgeDocumentPath({
        version: 1,
        provider: 'filez',
        sourceId: 'filez-main',
        spaceId: 'filez-ent',
        nodeId: 'ns:7',
        segments: [{ id: 'ns:7', title: '企业空间', kind: 'folder' }],
        pathKey: '/filez/filez-main/filez-ent/ns~3A7',
        displayPath: '/企业空间',
        pathHash: `sha256:${'c'.repeat(64)}`,
        pathVersion: 1,
      }),
    ).toMatchObject({ nodeId: 'ns:7', pathKey: '/filez/filez-main/filez-ent/ns~3A7' });

    const scope = parseKnowledgeScopeReference({
      version: 1,
      sourceId: 'feishu-main',
      spaceId: 'space-1',
      nodeId: 'folder-1',
      scope: 'subtree',
      pathKey: '/feishu/feishu-main/space-1/folder-1',
      pathHash: `sha256:${'b'.repeat(64)}`,
      breadcrumb: ['研发/平台'],
      accessToken: 'must-not-cross-the-host-boundary',
    });
    expect(scope).toEqual({
      version: 1,
      sourceId: 'feishu-main',
      spaceId: 'space-1',
      nodeId: 'folder-1',
      scope: 'subtree',
      pathKey: '/feishu/feishu-main/space-1/folder-1',
      pathHash: `sha256:${'b'.repeat(64)}`,
      breadcrumb: ['研发/平台'],
    });
    expect(parseKnowledgeScopeReference({ ...scope, pathKey: '/unsafe//path' })).toBeNull();
    expect(parseKnowledgeScopeReference({ ...scope, scope: 'contains_any' })).toBeNull();
  });
});
