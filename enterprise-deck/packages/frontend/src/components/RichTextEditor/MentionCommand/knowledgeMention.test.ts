import type { KnowledgeScopeReference, KnowledgeSelectionReference } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  decodeKnowledgeReference,
  decodeKnowledgeScopeReference,
  encodeKnowledgeReference,
  encodeKnowledgeScopeReference,
  getKnowledgeQuoteSummary,
} from './knowledgeMention';

const reference: KnowledgeSelectionReference = {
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
  quote: 'First line\n\n  second line',
  deepLink: 'https://knowledge.example.test/?page=one&block=block-1',
};

const scopeReference: KnowledgeScopeReference = {
  version: 1,
  sourceId: 'filez-main',
  spaceId: 'ent-1',
  nodeId: 'folder-1',
  scope: 'subtree',
  pathKey: '/filez/filez-main/ent-1/folder-1',
  pathHash: `sha256:${'d'.repeat(64)}`,
  breadcrumb: ['企业空间', '研发'],
};

describe('knowledge mention encoding', () => {
  it('round-trips a validated reference through a TipTap-safe string attribute', () => {
    expect(decodeKnowledgeReference(encodeKnowledgeReference(reference))).toEqual(reference);
  });

  it('rejects malformed or schema-invalid attributes', () => {
    expect(decodeKnowledgeReference('{')).toBeNull();
    expect(decodeKnowledgeReference(JSON.stringify({ ...reference, pageId: 'wrong' }))).toBeNull();
  });

  it('builds a compact one-line quote summary', () => {
    expect(getKnowledgeQuoteSummary(reference)).toBe('First line second line');
  });

  it('round-trips and validates retrieval scope attributes independently', () => {
    expect(decodeKnowledgeScopeReference(encodeKnowledgeScopeReference(scopeReference))).toEqual(
      scopeReference,
    );
    expect(
      decodeKnowledgeScopeReference(
        JSON.stringify({ ...scopeReference, scope: 'contains_any' }),
      ),
    ).toBeNull();
  });
});

