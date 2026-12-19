import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { KnowledgeCitationAnchor, KnowledgeCitationContext } from '@verdent/core/services/Application/KnowledgeAgentToolPort';
import { DocumentIcon, FileArchiveIcon, FileMarkdownIcon, FilePdfIcon, FilePresentationIcon, FileSpreadsheetIcon, FileWordIcon, ImageIcon, VideoIcon, Website3Icon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React, { useRef, useState } from 'react';
import { toastController } from '@/components/Toast';
import { enterpriseIdentityModel } from '../models/EnterpriseIdentityModel';
import { ipcService } from '../services/IPCService';
import { FileIcon } from './FileIcon';
import { KnowledgeCitationOriginalPreview, positionFilezOriginalPreview } from './KnowledgeCitationOriginalPreview';
import type { KnowledgeCitationLinkKind } from './knowledgeCitationProviders';
import { openUrlInPreview } from './MobileHtmlPreview/openUrlInPreview';
import {
  MARKDOWN_LINK_COLOR_CLASS_NAME,
  MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME,
  MARKDOWN_LINK_SPACING_CLASS_NAME,
  MARKDOWN_LINK_UNDERLINE_CLASS_NAME,
} from './markdownLinkStyles';

export type KnowledgeCitationFileKind =
  | 'knowledge_page'
  | 'pdf'
  | 'word'
  | 'presentation'
  | 'spreadsheet'
  | 'markdown'
  | 'text'
  | 'html'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'file';

const KNOWLEDGE_CITATION_FILE_TYPES: Array<{
  kind: KnowledgeCitationFileKind;
  extensions: string[];
}> = [
  { kind: 'pdf', extensions: ['pdf'] },
  { kind: 'word', extensions: ['doc', 'docx', 'odt', 'rtf'] },
  { kind: 'presentation', extensions: ['ppt', 'pptx', 'odp', 'key'] },
  { kind: 'spreadsheet', extensions: ['xls', 'xlsx', 'ods', 'csv', 'tsv'] },
  { kind: 'markdown', extensions: ['md', 'mdx'] },
  { kind: 'text', extensions: ['txt', 'log'] },
  { kind: 'html', extensions: ['html', 'htm'] },
  { kind: 'image', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'] },
  { kind: 'video', extensions: ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv'] },
  { kind: 'audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'] },
  { kind: 'archive', extensions: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz'] },
];

export function classifyKnowledgeCitationFile(
  title: string,
  href: string,
): KnowledgeCitationFileKind {
  const normalizedTitle = title.trim().toLowerCase();
  const titleExtension = /\.([a-z0-9]+)$/.exec(normalizedTitle)?.[1];
  let urlExtension: string | undefined;
  try {
    urlExtension = /\.([a-z0-9]+)$/.exec(new URL(href).pathname.toLowerCase())?.[1];
  } catch {
    urlExtension = undefined;
  }
  const extension = titleExtension ?? urlExtension;
  if (!extension) return 'knowledge_page';
  return KNOWLEDGE_CITATION_FILE_TYPES.find(item => item.extensions.includes(extension))?.kind ?? 'file';
}

function fileKindLabel(kind: KnowledgeCitationFileKind): string {
  return {
    knowledge_page: 'Knowledge page',
    pdf: 'PDF',
    word: 'Word',
    presentation: 'Presentation',
    spreadsheet: 'Spreadsheet',
    markdown: 'Markdown',
    text: 'Text',
    html: 'HTML',
    image: 'Image',
    video: 'Video',
    audio: 'Audio',
    archive: 'Archive',
    file: 'File',
  }[kind];
}

const CitationFileIcon: React.FC<{
  kind: KnowledgeCitationFileKind;
  title: string;
  size?: number;
}> = ({ kind, title, size = 24 }) => {
  const iconProps = { size, className: 'shrink-0' };
  if (kind === 'pdf') return <FilePdfIcon {...iconProps} />;
  if (kind === 'word') return <FileWordIcon {...iconProps} />;
  if (kind === 'presentation') return <FilePresentationIcon {...iconProps} />;
  if (kind === 'spreadsheet') return <FileSpreadsheetIcon {...iconProps} />;
  if (kind === 'markdown') return <FileMarkdownIcon {...iconProps} />;
  if (kind === 'archive') return <FileArchiveIcon {...iconProps} />;
  if (kind === 'image') return <ImageIcon {...iconProps} />;
  if (kind === 'video') return <VideoIcon {...iconProps} />;
  if (kind === 'html') return <Website3Icon {...iconProps} />;
  if (kind === 'knowledge_page') return <DocumentIcon {...iconProps} />;
  return <FileIcon path={title} isDirectory={false} size={size} className='shrink-0' />;
};


function anchorLabel(anchor: KnowledgeCitationAnchor | undefined): string {
  if (!anchor) return '';
  if (anchor.page) {
    const page = anchor.page;
    return t`Page ${page}`;
  }
  if (anchor.slide) {
    const slide = anchor.slide;
    return t`Slide ${slide}`;
  }
  if (anchor.sheet && anchor.row_range?.length === 2) {
    const sheet = anchor.sheet;
    const [start, end] = anchor.row_range;
    return t`${sheet} · Rows ${start}–${end}`;
  }
  if (anchor.line_range?.length === 2) {
    const [start, end] = anchor.line_range;
    return t`Lines ${start}–${end}`;
  }
  if (anchor.para_index !== undefined) {
    const paragraph = anchor.para_index + 1;
    return t`Paragraph ${paragraph}`;
  }
  if (anchor.time_range_ms?.length === 2) {
    const startSeconds = Math.floor(anchor.time_range_ms[0]! / 1_000);
    const endSeconds = Math.ceil(anchor.time_range_ms[1]! / 1_000);
    return t`${startSeconds}–${endSeconds} seconds`;
  }
  return '';
}

export interface KnowledgeCitationPreviewCardProps {
  href: string;
  onClick: React.MouseEventHandler<HTMLAnchorElement>;
  linkKind: KnowledgeCitationLinkKind;
  fileKind: KnowledgeCitationFileKind;
  title: string;
  sourceLabel: string;
  context?: KnowledgeCitationContext;
  displayMode?: 'expanded' | 'compact';
  children: React.ReactNode;
}

export const KnowledgeCitationPreviewCard: React.FC<KnowledgeCitationPreviewCardProps> = observer(({
  href, onClick, linkKind, fileKind, title, sourceLabel, context, displayMode = 'expanded', children,
}) => {
  useLingui();
  const [opening, setOpening] = useState(false);
  const pendingOpen = useRef(false);
  const resolvedOriginal = useRef<{ identity: object; href: string; openURL: string } | undefined>(undefined);
  const page = fileKind === 'pdf'
    ? context?.anchor?.page ?? context?.pageNumber
    : fileKind === 'presentation' ? context?.anchor?.slide ?? context?.anchor?.page ?? context?.pageNumber : undefined;
  const location = anchorLabel(context?.anchor ?? (context?.pageNumber ? { page: context.pageNumber } : undefined));
  const handleClick: React.MouseEventHandler<HTMLAnchorElement> = event => {
    event.preventDefault();
    event.stopPropagation();
    // Images are already rendered in the conversation. Repeated clicks must
    // never fetch the source again or reset the inline viewer.
    if (fileKind === 'image') return;
    const identity = enterpriseIdentityModel.state;
    let documentIdentity = context?.docId && context.spaceId
      ? `${linkKind}:${context.spaceId}:${context.docId}` : href;
    if (linkKind === 'filez') {
      const source = new URL(href);
      documentIdentity = `filez:${context?.spaceId ?? ''}:${source.searchParams.get('nsid')}:${source.searchParams.get('neid')}`;
    }
    const resourceKey = JSON.stringify([identity?.origin, identity?.user?.organizationId, identity?.user?.userId, documentIdentity]);
    const openOriginal = (url: string) => openUrlInPreview({
      url: positionFilezOriginalPreview(url, page), title, resourceKey,
    });
    const requiresAuthorizedOpen = linkKind === 'filez' || href.startsWith('verdent-knowledge://');
    if (!requiresAuthorizedOpen) {
      if (/^https?:\/\//i.test(href)) void openOriginal(href);
      else onClick(event);
      return;
    }
    if (pendingOpen.current) return;
    const showError = () => toastController.error({
      title: t`Failed to open link`,
      description: t`Unable to open this link`,
    });
    if (identity?.status !== 'signed_in') {
      showError();
      return;
    }
    if (['pdf', 'word', 'presentation', 'spreadsheet', 'audio', 'video', 'markdown', 'text', 'html'].includes(fileKind)) {
      void Promise.resolve(openUrlInPreview({
        url: href,
        title,
        resourceKey,
        sourceDocument: {
          href,
          context,
          page,
          landscape: fileKind === 'presentation' || fileKind === 'spreadsheet',
        },
      })).catch(showError);
      return;
    }
    const cached = resolvedOriginal.current;
    if (cached?.identity === identity && cached.href === href) {
      void Promise.resolve().then(() => openOriginal(cached.openURL)).catch(showError);
      return;
    }
    pendingOpen.current = true;
    setOpening(true);
    // Resolve only the authorized provider source; document viewers belong
    // to the right-side Browser, never to the conversation feed.
    void ipcService.enterpriseKnowledge.previewOriginalCitation(href, context)
      .then(preview => {
        if (enterpriseIdentityModel.state !== identity) throw new Error('Enterprise identity changed');
        if (!preview?.openURL) throw new Error('Original source URL unavailable');
        resolvedOriginal.current = { identity, href, openURL: preview.openURL };
        return openOriginal(preview.openURL);
      })
      .catch(showError)
      .finally(() => { pendingOpen.current = false; setOpening(false); });
  };
  const citationLink = (
    <a
      href={href}
      onClick={handleClick}
      aria-busy={opening}
      data-testid='knowledge-citation-card'
      data-knowledge-citation-kind={linkKind}
      data-knowledge-citation-file-kind={fileKind}
      data-knowledge-citation-display={displayMode}
      data-knowledge-citation-layout={fileKind === 'image' ? 'visual' : 'inline'}
      className={`group/knowledge-citation inline-flex max-w-full cursor-pointer items-center gap-1 align-middle text-left no-underline transition-colors focus-visible:underline focus-visible:decoration-[0.5px] focus-visible:outline-none ${MARKDOWN_LINK_COLOR_CLASS_NAME} ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`}
    >
      <span className='flex size-5 shrink-0 items-center justify-center'>
        <CitationFileIcon kind={fileKind} title={title} size={16} />
      </span>
      <span className='min-w-0 truncate'>{children}</span>
      <span className='sr-only'>
        {`, ${fileKindLabel(fileKind)}, ${sourceLabel}${location ? `, ${location}` : ''}`}
      </span>
    </a>
  );
  if (fileKind !== 'image') return citationLink;
  return (
    <div className='my-2 w-fit max-w-full'>
      {citationLink}
      <div className='mt-1.5 max-w-full'>
        <KnowledgeCitationOriginalPreview
          href={href}
          title={title}
          context={context}
          landscape={false}
          adaptiveImage
        />
      </div>
    </div>
  );
});
