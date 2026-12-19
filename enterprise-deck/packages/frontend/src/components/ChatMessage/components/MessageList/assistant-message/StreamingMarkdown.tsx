import { transformMarkdownProse } from '@verdent/shared/functions';
import React, { useMemo } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import { classifyKnowledgeCitationHref } from '@/components/knowledgeCitationProviders';
import { isAllowedExternalAppLink } from '@/components/markdownExternalLinks';
import { InlineMath, rehypeMathOverflow } from './MarkdownMath';
import { remarkMessageMath } from './remarkMessageMath';
import './StreamingMarkdown.css';

import {
  rehypeStreamingSegments,
  StreamingSegmentSpan,
  StreamingSegmentTimelineProvider,
} from './StreamingTextSegments';

export { segmentStreamingText } from './StreamingTextSegments';

// Keep Unicode path segments intact while separating prose that remark-gfm
// absorbs after an autolink when there is no whitespace boundary.
const TRAILING_PROSE_BOUNDARY =
  /[，。！？；：、…）]|[?!.,;:（(](?=[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF])/u;

const IMAGE_RESOURCE_EXTENSION_RE =
  /\.(?:apng|avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp)(?:$|[/?#&=])/i;

interface MarkdownTreeNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  title?: string | null;
  children?: MarkdownTreeNode[];
}

function isImageResource(url: string): boolean {
  if (/^data:image\//i.test(url)) return true;

  try {
    return IMAGE_RESOURCE_EXTENSION_RE.test(decodeURIComponent(url));
  } catch {
    return IMAGE_RESOURCE_EXTENSION_RE.test(url);
  }
}

function remarkNormalizeNonImageImages() {
  return (tree: MarkdownTreeNode) => {
    const walk = (node: MarkdownTreeNode) => {
      if (!node.children) return;

      node.children = node.children.map(child => {
        if (child.type === 'image' && child.url && !isImageResource(child.url)) {
          return {
            type: 'link',
            url: child.url,
            title: child.title,
            children: [
              {
                type: 'text',
                value: child.alt || child.url,
              },
            ],
          };
        }

        walk(child);
        return child;
      });
    };

    walk(tree);
  };
}

interface MarkdownAstNode {
  type: string;
  url?: string;
  value?: string;
  children?: MarkdownAstNode[];
}

function stripUrlTrailing(url: string): { clean: string; trailing: string } {
  const cutAt = url.search(TRAILING_PROSE_BOUNDARY);
  if (cutAt === -1) return { clean: url, trailing: '' };
  return { clean: url.slice(0, cutAt), trailing: url.slice(cutAt) };
}

function remarkFixAutolinkTrailing() {
  return (tree: MarkdownAstNode) => {
    const walk = (n: MarkdownAstNode, idx: number, parent: MarkdownAstNode | null) => {
      if (n.type === 'link' && n.url) {
        const url = n.url;
        if (url.startsWith('http://') || url.startsWith('https://')) {
          const { clean, trailing } = stripUrlTrailing(url);
          if (trailing) {
            n.url = clean;
            for (const child of n.children ?? []) {
              if (child.type === 'text' && typeof child.value === 'string' && child.value.endsWith(trailing)) {
                child.value = child.value.slice(0, child.value.length - trailing.length);
              }
            }
            if (parent?.children) {
              parent.children.splice(idx + 1, 0, { type: 'text', value: trailing });
            }
          }
        }
      }
      if (n.children) n.children.forEach((child, i) => walk(child, i, n));
    };
    walk(tree, 0, null);
  };
}

const remarkPlugins: NonNullable<React.ComponentProps<typeof ReactMarkdown>['remarkPlugins']> = [
  [remarkGfm, { singleTilde: false }],
  remarkMessageMath,
  remarkNormalizeNonImageImages,
  remarkFixAutolinkTrailing,
];
const rehypePlugins = [rehypeKatex, rehypeMathOverflow];

// Compose math and streaming behavior here; neither renderer owns the other.
function withMathSpan(components: React.ComponentProps<typeof ReactMarkdown>['components']) {
  const PlainSpan = components?.span;
  return {
    ...components,
    span: (props: React.ComponentProps<typeof InlineMath>) => {
      if (props.className?.split(/\s+/).includes('message-math-inline')) return <InlineMath {...props} />;
      if (PlainSpan && typeof PlainSpan !== 'string') return <PlainSpan {...props} />;
      const { node: _node, ...spanProps } = props;
      return React.createElement(PlainSpan ?? 'span', spanProps);
    },
  };
}

// Strip <sup>...</sup> wrappers so citation markers like `<sup>[21]</sup>`
// render as plain `[21]` instead of leaking the literal tags into the UI
// (react-markdown does not parse raw HTML, so without this the tags show up
// verbatim in the rendered output).
function stripSupTags(content: string): string {
  return content.replace(/<sup>([\s\S]*?)<\/sup>/gi, '$1');
}

function extractPrefixedFilePath(url: string): string {
  const match = /^([a-z][a-z\d+.-]+):([\s\S]+)$/i.exec(url);
  if (!match) return url;
  const [, scheme, path] = match;
  // Preserve real URL schemes and the sanitizer's rejection of executable URLs.
  // An authority (//host) is not evidence of a local filesystem path.
  if (/^(?:https?|ircs?|mailto|xmpp|ftp|ftps|file|verdent-preview|javascript|vbscript|data|blob)$/i.test(scheme)) {
    return url;
  }
  return /^(?:\/(?![/\\])|[a-z]:[/\\])/i.test(path) ? path : url;
}

function normalizeLocalMarkdownDestinations(content: string, linkStart: RegExp): string {
  let cursor = 0;
  let normalized = '';
  let match: RegExpExecArray | null;

  while ((match = linkStart.exec(content))) {
    const destinationStart = match.index + match[0].length;
    let parenthesisDepth = 0;
    let destinationEnd = destinationStart;

    for (; destinationEnd < content.length; destinationEnd++) {
      const char = content[destinationEnd];
      if (char === '\r' || char === '\n') break;
      if (char === '(') {
        parenthesisDepth++;
      } else if (char === ')') {
        if (parenthesisDepth === 0) break;
        parenthesisDepth--;
      }
    }

    if (destinationEnd >= content.length || content[destinationEnd] !== ')') {
      continue;
    }

    const rawDestination = content.slice(destinationStart, destinationEnd);
    const titleMatch = rawDestination.match(
      /^([\s\S]*?)([ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^)\r\n]*\))[ \t]*)$/,
    );
    const originalPath = titleMatch?.[1] ?? rawDestination;
    const localPath = extractPrefixedFilePath(originalPath);
    if (!/^(?:\/(?!\/)|[a-z]:[/\\])/i.test(localPath)) continue;
    const title = titleMatch?.[2] ?? '';
    const windowsPathMatch = localPath.match(
      /^([a-zA-Z]:)(?:\\\\|\\|\/)+(.*)$/,
    );
    let normalizedDestination: string | undefined;

    if (windowsPathMatch) {
      const normalizedPath =
        `${windowsPathMatch[1]}/${windowsPathMatch[2]}`.replace(
          /(?:\\\\|\\|\/)+/g,
          '/',
        );
      const encodedPath = normalizedPath
        .split('/')
        .map((segment, index) =>
          index === 0
            ? segment
            : encodeURIComponent(segment)
                .replace(/\(/g, '%28')
                .replace(/\)/g, '%29'),
        )
        .join('/');
      normalizedDestination = `verdent-preview:///${encodedPath}${title}`;
    } else if (/[ \t]/.test(localPath)) {
      normalizedDestination = `<${localPath}>${title}`;
    } else if (localPath !== originalPath) {
      normalizedDestination = `${localPath}${title}`;
    }

    if (!normalizedDestination) continue;

    normalized += content.slice(cursor, destinationStart);
    normalized += normalizedDestination;
    cursor = destinationEnd;
    linkStart.lastIndex = destinationEnd + 1;
  }

  return cursor === 0 ? content : normalized + content.slice(cursor);
}

function normalizeLocalMarkdownImages(content: string): string {
  return normalizeLocalMarkdownDestinations(
    content,
    /!\[[^\]\r\n]*\]\((?=\/(?!\/)|[a-zA-Z]:(?:\\\\|\\|\/))/g,
  );
}

function normalizeLocalMarkdownLinks(content: string): string {
  return normalizeLocalMarkdownDestinations(
    content,
    /(?<!!)\[[^\]\r\n]*\]\((?=\/(?!\/)|[a-zA-Z]:(?:\\\\|\\|\/)|[a-zA-Z][a-zA-Z\d+.-]+:(?:\/(?![/\\])|[a-zA-Z]:[/\\]))/g,
  );
}

export function normalizeMarkdownContent(content: string): string {
  return transformMarkdownProse(content, value => {
    const normalizedImages = stripSupTags(value).replace(
      /!\[([^\]\r\n]*)\][ \t]*\r?\n[ \t]*(\([^\r\n]*\))/g,
      '![$1]$2',
    );
    return normalizeLocalMarkdownLinks(normalizeLocalMarkdownImages(normalizedImages));
  });
}

const FILE_URI_RE = /^file:\/\//i;

function safeMarkdownUrlTransform(url: string, key: string, node: Readonly<{ tagName?: string }>): string {
  if (key === 'href' && node.tagName === 'a') {
    // Also cover reference-style and angle-bracket destinations parsed by Markdown.
    const path = extractPrefixedFilePath(url);
    if (path !== url) {
      url = /^[a-z]:[/\\]/i.test(path)
        ? `verdent-preview:///${path.replace(/\\/g, '/')}`
        : path;
    }
  }
  const isLocalPreviewImage =
    key === 'src' && node.tagName === 'img' && url.startsWith('verdent-preview:///');
  const isLocalPreviewLink =
    key === 'href' && node.tagName === 'a' && url.startsWith('verdent-preview:///');
  // `defaultUrlTransform` only allows http/https/mailto-like protocols, so a
  // `file://` destination would be blanked out and the anchor would degrade to
  // plain text. Keep it for links only (never for `img` src) so MarkdownAnchor
  // can normalize the URI and probe the path like any other file link.
  const isLocalFileLink = key === 'href' && node.tagName === 'a' && FILE_URI_RE.test(url);
  const isExternalAppLink =
    key === 'href' && node.tagName === 'a' && isAllowedExternalAppLink(url);
  const isKnowledgeCitationLink =
    key === 'href' && node.tagName === 'a' && Boolean(classifyKnowledgeCitationHref(url));
  if (isLocalPreviewImage || isLocalPreviewLink || isLocalFileLink || isExternalAppLink || isKnowledgeCitationLink) {
    return url;
  }
  return defaultUrlTransform(url);
}

interface MemoizedMarkdownProps {
  content: string;
  components: React.ComponentProps<typeof ReactMarkdown>['components'];
  isFirstBlock?: boolean;
  hasFollowingBlock?: boolean;
  nextBlockStartsCompactContent?: boolean;
}

const FIRST_MARKDOWN_BLOCK_CLASS_NAME =
  'contents [&>ol:first-child]:mt-0 [&>ul:first-child]:mt-0';
const NON_FINAL_MARKDOWN_BLOCK_CLASS_NAME =
  '[&>p:last-child]:!mb-5 [&>ol:last-child]:!mb-4 [&>ul:last-child]:!mb-4';
const NON_FINAL_MARKDOWN_BLOCK_BEFORE_COMPACT_CONTENT_CLASS_NAME =
  '[&>p:last-child]:!mb-0 [&>ol:last-child]:!mb-4 [&>ul:last-child]:!mb-4';
const COMPACT_AFTER_PARAGRAPH_BLOCK =
  /^\s*(?:[-*+]\s+|\d+[.)]\s+|`{3,}|~{3,})/;

function startsCompactAfterParagraph(content: string | undefined): boolean {
  return Boolean(content && COMPACT_AFTER_PARAGRAPH_BLOCK.test(content));
}

export const MemoizedMarkdown = React.memo<MemoizedMarkdownProps>(
  ({
    content,
    components,
    isFirstBlock = true,
    hasFollowingBlock = false,
    nextBlockStartsCompactContent = false,
  }) => {
    const markdownComponents = useMemo(
      () => withMathSpan(components),
      [components],
    );
    if (!content) return null;
    const trailingSpacingClassName = hasFollowingBlock
      ? nextBlockStartsCompactContent
        ? NON_FINAL_MARKDOWN_BLOCK_BEFORE_COMPACT_CONTENT_CLASS_NAME
        : NON_FINAL_MARKDOWN_BLOCK_CLASS_NAME
      : '';
    return (
      <div
        className={`${isFirstBlock ? FIRST_MARKDOWN_BLOCK_CLASS_NAME : 'contents'} ${trailingSpacingClassName}`.trim()}
      >
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={markdownComponents}
          urlTransform={safeMarkdownUrlTransform}
        >
          {normalizeMarkdownContent(content)}
        </ReactMarkdown>
      </div>
    );
  },
  (prev, next) =>
    prev.content === next.content &&
    prev.components === next.components &&
    prev.isFirstBlock === next.isFirstBlock &&
    prev.hasFollowingBlock === next.hasFollowingBlock &&
    prev.nextBlockStartsCompactContent === next.nextBlockStartsCompactContent,
);

interface StreamingMarkdownProps {
  content: string;
  components: React.ComponentProps<typeof ReactMarkdown>['components'];
}

export const StreamingMarkdown: React.FC<StreamingMarkdownProps> = ({ content, components }) => {
  if (!content) return null;
  return (
    <span className={`streaming-text ${FIRST_MARKDOWN_BLOCK_CLASS_NAME}`}>
      <StreamingMarkdownTail content={content} components={components} />
    </span>
  );
};

interface StreamingMarkdownWithBlocksProps {
  /** Already committed blocks (stable, won't re-render) */
  committedBlocks: string[];
  /** Currently streaming content */
  streamingContent: string;
  components: React.ComponentProps<typeof ReactMarkdown>['components'];
}

interface StreamingMarkdownTailProps {
  content: string;
  components: React.ComponentProps<typeof ReactMarkdown>['components'];
}

const streamingRehypePlugins = [rehypeStreamingSegments, ...rehypePlugins];

function StreamingMarkdownTail({ content, components }: StreamingMarkdownTailProps) {
  const streamingComponents = useMemo(
    () => withMathSpan({ ...components, span: StreamingSegmentSpan }),
    [components],
  );

  return (
    <StreamingSegmentTimelineProvider>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={streamingRehypePlugins}
        components={streamingComponents}
        urlTransform={safeMarkdownUrlTransform}
      >
        {normalizeMarkdownContent(content)}
      </ReactMarkdown>
    </StreamingSegmentTimelineProvider>
  );
}

/**
 * Optimized streaming markdown that:
 * - Only re-parses newly committed blocks
 * - Uses stable keys for committed blocks to avoid unnecessary re-renders
 * - Renders streaming content separately
 */
export const StreamingMarkdownWithBlocks: React.FC<StreamingMarkdownWithBlocksProps> = React.memo(
  ({ committedBlocks, streamingContent, components }) => {
    return (
      <>
        {committedBlocks.map((block, index) => (
          <MemoizedMarkdown
            key={`committed-${index}`}
            content={block}
            components={components}
            isFirstBlock={index === 0}
            hasFollowingBlock={
              index < committedBlocks.length - 1 || Boolean(streamingContent)
            }
            nextBlockStartsCompactContent={startsCompactAfterParagraph(
              committedBlocks[index + 1] ?? streamingContent,
            )}
          />
        ))}
        {streamingContent && (
          <span
            key='streaming-tail-container'
            className={
              committedBlocks.length === 0
                ? `streaming-text ${FIRST_MARKDOWN_BLOCK_CLASS_NAME}`
                : 'streaming-text'
            }
          >
            <StreamingMarkdownTail
              key='streaming-tail'
              content={streamingContent}
              components={components}
            />
          </span>
        )}
      </>
    );
  },
  (prev, next) =>
    prev.committedBlocks === next.committedBlocks &&
    prev.streamingContent === next.streamingContent &&
    prev.components === next.components,
);
