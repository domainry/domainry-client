import { describe, expect, it } from 'vitest';
import { messageSerializer } from '../../functions/MessageSerializer';
import type { UserMessageContent } from '../../types/message';
import { convertPromptToInputParts } from '../Agent/tsAgentInputConversion';

describe('tsAgentInputConversion', () => {
  it('converts a display label message to an agent text part', () => {
    const content: UserMessageContent[] = [
      {
        type: 'display_label',
        id: 'build-product',
        label: 'Build a product',
        icon: 'personalization',
        message: 'Use the product-building workflow.',
      },
      { type: 'text', text: 'Build a scheduling app' },
    ];

    expect(convertPromptToInputParts(content, '')).toEqual([
      { type: 'text', text: 'Use the product-building workflow.' },
      { type: 'text', text: 'Build a scheduling app' },
    ]);
  });

  it('omits a legacy display-only label without a message', () => {
    const content: UserMessageContent[] = [
      {
        type: 'display_label',
        id: 'build-product',
        label: 'Build a product',
        icon: 'personalization',
      },
    ];

    expect(convertPromptToInputParts(content, '')).toEqual([]);
  });

  it('includes the display label message in the serialized agent raw text', () => {
    const prompt = messageSerializer.userMessageToVerdentJSONMessage({
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'display_label',
              id: 'generate-video',
              label: 'Generate Video',
              icon: 'video',
              message: 'Generate a video.',
            },
            { type: 'text', text: ' Create a realistic scene.' },
          ],
        },
      ],
    });

    expect(prompt.rawText).toBe('Generate a video. Create a realistic scene.\n\n');
  });

  it('preserves skill mention scope when converting to ts-agent input parts', () => {
    const content: UserMessageContent[] = [
      {
        type: 'mention',
        subtype: 'skill',
        skillId: 'create-image',
        name: 'create-image',
        description: 'Generate and edit images via the create-image skill.',
        scope: 'worker',
      },
      { type: 'text', text: ' 按时吃饭的 图片 做一个' },
    ];

    expect(convertPromptToInputParts(content, '')[0]).toMatchObject({
      type: 'mention',
      subtype: 'skill',
      skillId: 'create-image',
      name: 'create-image',
      description: 'Generate and edit images via the create-image skill.',
      scope: 'worker',
    });
  });

  it('preserves image annotation mentions when converting to ts-agent input parts', () => {
    const content: UserMessageContent[] = [
      {
        type: 'mention',
        subtype: 'image-annotation',
        name: 'mask.png',
        imagePath: '/tmp/image.png',
        maskPath: '/tmp/mask.png',
        comment: 'remove the background',
      },
    ];

    expect(convertPromptToInputParts(content, '')[0]).toEqual({
      type: 'mention',
      subtype: 'image-annotation',
      name: 'mask.png',
      imagePath: '/tmp/image.png',
      maskPath: '/tmp/mask.png',
      comment: 'remove the background',
    });
  });

  it('preserves structured Knowledge references instead of flattening the quote', () => {
    const reference = {
      version: 1,
      libraryId: `klib_${'a'.repeat(32)}`,
      libraryKind: 'shared',
      pageId: `kpage_${'b'.repeat(32)}`,
      title: 'Release notes',
      contentType: 'document',
      source: 'draft',
      pageRevision: 7,
      draftRevision: 11,
      contentSha256: 'c'.repeat(64),
      anchor: { kind: 'document_blocks', blockIds: ['block-1'] },
      quote: 'Selected content',
      deepLink: 'https://knowledge.example.test/?knowledge_page=page',
    } as const;
    const content: UserMessageContent[] = [
      {
        type: 'mention',
        subtype: 'knowledge',
        name: 'Release notes',
        reference,
      },
    ];

    expect(convertPromptToInputParts(content, '')[0]).toEqual({
      type: 'mention',
      subtype: 'knowledge',
      name: 'Release notes',
      reference,
    });
  });

  it('passes an @ Knowledge scope as a path filter without requesting retrieval', () => {
    const reference = {
      version: 1,
      sourceId: 'filez-main',
      spaceId: 'filez-ent',
      nodeId: 'folder-7',
      scope: 'subtree',
      pathKey: '/filez/filez-main/filez-ent/folder-7',
      pathHash: `sha256:${'a'.repeat(64)}`,
      breadcrumb: ['企业空间', '研发资料'],
    } as const;
    const content: UserMessageContent[] = [{
      type: 'mention',
      subtype: 'knowledge_scope',
      name: '研发资料',
      reference,
    }];

    expect(convertPromptToInputParts(content, '')).toEqual([{
      type: 'text',
      text: [
        '[Knowledge search path filter]',
        'This @ selection does not itself request a search.',
        'The host has bound this reference as the current retrieval path scope; do not add or override path parameters in tool arguments.',
        'For a Knowledge search or read request, this remote path is the exclusive evidence boundary.',
        'You may inspect an attached image to form search terms, but do not scan, open, download, or compare local files to identify or verify the remote Knowledge document.',
        `Path prefix: ${reference.pathKey}`,
        `Scope reference JSON: ${JSON.stringify(reference)}`,
      ].join('\n'),
    }]);
  });
});
