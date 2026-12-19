import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { decodeKnowledgeCitationContextTitle } from '@verdent/core/services/Agent/KnowledgeCitationIntegrity';
import { IconButton, Tooltip } from '@verdent/design';
import {
  EarthIcon,
  EditPlanWindowIcon,
} from '@verdent/design/icons';
import { SafeVideo } from '@verdent/design/v2';
import { reaction } from 'mobx';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Components } from 'react-markdown';
import { toastController } from '@/components/Toast';
import type { ModelTransport } from '@/models/modelTransport';
import type { ProjectSourceKind } from '@/models/projectSource';
import { URI } from '@/platform/common/uri';
import { appController } from '../models/AppController';
import { normalizeFileUri, openFileIntent } from '../services/editor/openFileIntent';
import { ipcService } from '../services/IPCService';
import { isSubPath, joinPathSegments } from '../utils/filePath';
import { getLocalFilePath } from '../utils/localFilePath';
import { telemetry } from '../utils/telemetry';
import {
  ChatMessageContext,
  type ChatMessageContextValue,
} from './ChatMessage/context/ChatMessageContext';

import { CodeBlock } from './CodeBlock';
import { STANDALONE_WORKSPACE_ID } from './FileEditor/workspace/standaloneEditorIds';
import { FileIcon } from './FileIcon';
import {
  classifyKnowledgeCitationFile,
  type KnowledgeCitationFileKind,
  KnowledgeCitationPreviewCard,
} from './KnowledgeCitationPreviewCard';
import {
  classifyKnowledgeCitationHref,
  type KnowledgeCitationLinkKind,
  knowledgeCitationSourceLabel,
} from './knowledgeCitationProviders';
import { markdownTableComponents } from './MarkdownTableComponents';
import { MermaidBlock } from './MermaidBlock';
import { openUrlInPreview } from './MobileHtmlPreview/openUrlInPreview';
import { extractMarkdownCodeLanguage } from './markdownCodeLanguage';
import { isAllowedExternalAppLink } from './markdownExternalLinks';
import {
  MARKDOWN_LINK_COLOR_CLASS_NAME,
  MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME,
  MARKDOWN_LINK_SPACING_CLASS_NAME,
  MARKDOWN_LINK_UNDERLINE_CLASS_NAME,
} from './markdownLinkStyles';
import {
  cachePathOpenability,
  cachePathType,
  getCachedPathOpenability,
  getCachedPathType,
  type OpenablePathType,
  type PathOpenableCacheIdentity,
  probePathTypeWithCache,
} from './markdownPathOpenability';
import { ImagePreviewModal } from './RichTextEditor/ImageAttachment/ImagePreviewModal';

export {
  classifyKnowledgeCitationFile,
  type KnowledgeCitationFileKind,
} from './KnowledgeCitationPreviewCard';
export { classifyKnowledgeCitationHref, type KnowledgeCitationLinkKind } from './knowledgeCitationProviders';

interface MarkdownImageDimensions {
  width: number;
  height: number;
}

const markdownImageDimensionsCache = new Map<string, MarkdownImageDimensions>();

const INLINE_CODE_CLASS_NAME =
  'inline box-decoration-clone rounded-[6px] bg-black-clear-6-v2 px-[6px] py-px font-mono text-[13px] no-underline [overflow-wrap:anywhere] [word-break:break-word]';

// True while rendering the children of an openable markdown link. Inline code
// inside a link must stay purely presentational (pill only): adding its own
// file-link / URL click behavior would nest interactive elements (or nested
// <a> tags) and stack conflicting link + highlight styles.
const InsideMarkdownLinkContext = React.createContext(false);

function citationTitleText(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map(child => typeof child === 'string' || typeof child === 'number' ? String(child) : '')
    .join(' ')
    .trim();
}

const KNOWLEDGE_CITATION_MARKDOWN_LINK =
  /(?<!!)\[([^\]\r\n]+)\]\(\s*(<[^>\r\n]+>|[^\s)]+)(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?\s*\)/g;

const KNOWLEDGE_CITATION_SEPARATOR_ONLY = /^\s*[、，,;；]+\s*$/u;

function isBlockKnowledgeCitationReactChild(child: React.ReactNode): boolean {
  if (!React.isValidElement(child)) return false;
  const { href, children } = child.props as { href?: unknown; children?: React.ReactNode };
  if (typeof href !== 'string' || classifyKnowledgeCitationHref(href) === null) return false;
  return classifyKnowledgeCitationFile(citationTitleText(children), href) === 'image';
}

/**
 * Markdown authors commonly join inline source links with Chinese punctuation.
 * Only image citations still render as block previews. Remove separator-only
 * text between two image previews, while preserving punctuation between compact
 * inline file references.
 */
export function suppressKnowledgeCitationCardSeparators(
  children: React.ReactNode,
): React.ReactNode[] {
  const items = React.Children.toArray(children);
  return items.filter((child, index) => {
    if (typeof child !== 'string' || !KNOWLEDGE_CITATION_SEPARATOR_ONLY.test(child)) return true;
    return !(
      isBlockKnowledgeCitationReactChild(items[index - 1]) &&
      isBlockKnowledgeCitationReactChild(items[index + 1])
    );
  });
}

function knowledgeCitationDocumentIdentity(href: string, title: string | undefined): string | null {
  const context = decodeKnowledgeCitationContextTitle(title);
  const kind = classifyKnowledgeCitationHref(href) ?? context?.provider;
  if (!kind) return null;
  if (context?.spaceId && context.docId) {
    return `${kind}\u0000${context.spaceId}\u0000${context.docId}`;
  }
  if (kind === 'filez') {
    try {
      const url = new URL(href);
      const namespaceID = url.searchParams.get('nsid');
      const nodeID = url.searchParams.get('neid');
      if (namespaceID && nodeID) return `filez\u0000${namespaceID}\u0000${nodeID}`;
    } catch {
      return null;
    }
  }
  return `${kind}\u0000${href}`;
}

export function countUniqueKnowledgeCitationDocuments(markdown: string): number {
  const identities = new Set<string>();
  let fence: '`' | '~' | null = null;
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^\s*(```+|~~~+)/)?.[1];
    if (marker) {
      const kind = marker[0] as '`' | '~';
      if (fence === null) fence = kind;
      else if (fence === kind) fence = null;
      continue;
    }
    if (fence !== null) continue;
    KNOWLEDGE_CITATION_MARKDOWN_LINK.lastIndex = 0;
    for (const match of line.matchAll(KNOWLEDGE_CITATION_MARKDOWN_LINK)) {
      const rawHref = match[2] ?? '';
      const href = rawHref.startsWith('<') && rawHref.endsWith('>')
        ? rawHref.slice(1, -1)
        : rawHref;
      const identity = knowledgeCitationDocumentIdentity(
        href,
        match[3] ?? match[4] ?? match[5],
      );
      if (identity) identities.add(identity);
    }
  }
  return identities.size;
}

export function deduplicateKnowledgeCitationLinks(markdown: string): string {
  const seenDocuments = new Set<string>();
  let fence: '`' | '~' | null = null;
  return markdown.split('\n').map(line => {
    const marker = line.match(/^\s*(```+|~~~+)/)?.[1];
    if (marker) {
      const kind = marker[0] as '`' | '~';
      if (fence === null) fence = kind;
      else if (fence === kind) fence = null;
      return line;
    }
    if (fence !== null) return line;
    KNOWLEDGE_CITATION_MARKDOWN_LINK.lastIndex = 0;
    return line.replace(
      KNOWLEDGE_CITATION_MARKDOWN_LINK,
      (match, label: string, rawHref: string, doubleTitle?: string, singleTitle?: string, parenthesizedTitle?: string) => {
        const href = rawHref.startsWith('<') && rawHref.endsWith('>')
          ? rawHref.slice(1, -1)
          : rawHref;
        const identity = knowledgeCitationDocumentIdentity(
          href,
          doubleTitle ?? singleTitle ?? parenthesizedTitle,
        );
        if (!identity) return match;
        if (seenDocuments.has(identity)) return label;
        seenDocuments.add(identity);
        return match;
      },
    );
  }).join('\n');
}

interface MarkdownAstNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: { href?: unknown };
  children?: MarkdownAstNode[];
}

function markdownAstText(node: MarkdownAstNode): string {
  if (node.type === 'text') return node.value ?? '';
  return node.children?.map(markdownAstText).join('') ?? '';
}

function hasBlockKnowledgeCitation(node: MarkdownAstNode | undefined): boolean {
  return node?.children?.some(child =>
    child.type === 'element' &&
    child.tagName === 'a' &&
    typeof child.properties?.href === 'string' &&
    Boolean(classifyKnowledgeCitationHref(child.properties.href)) &&
    classifyKnowledgeCitationFile(markdownAstText(child), child.properties.href) === 'image') ?? false;
}

export const CLICKABLE_INLINE_FILE_PATH_CLASS_NAME = `cursor-pointer ${MARKDOWN_LINK_COLOR_CLASS_NAME} [overflow-wrap:anywhere] [word-break:break-word] ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`;

const MARKDOWN_PARAGRAPH_CLASS_NAME =
  'mt-0 mb-5 text-[14px] leading-[22px] last:mb-0 [&:has(+ul)]:mb-0 [&:has(+ol)]:mb-0 [&:has(+.markdown-code-block)]:mb-0';

const MARKDOWN_LIST_ITEM_CLASS_NAME =
  'm-0 text-[14px] leading-[22px] [&>ul]:!mt-2 [&>ol]:!mt-2 [&>ul]:!mb-0 [&>ol]:!mb-0';
const MARKDOWN_TASK_LIST_ITEM_CLASS_NAME =
  'list-none [&>input[type=checkbox]]:mr-2 [&>input[type=checkbox]]:align-middle';

function mergeMarkdownClassNames(
  baseClassName: string,
  className: string | undefined,
): string {
  return className ? `${baseClassName} ${className}` : baseClassName;
}

function markdownListItemClassName(className: string | undefined): string {
  const isTaskListItem = className?.split(/\s+/).includes('task-list-item');
  return mergeMarkdownClassNames(
    `${MARKDOWN_LIST_ITEM_CLASS_NAME} ${
      isTaskListItem ? MARKDOWN_TASK_LIST_ITEM_CLASS_NAME : ''
    }`.trim(),
    className,
  );
}

const MarkdownFileLinkIcon: React.FC<{ path: string }> = ({ path }) => (
  <FileIcon
    path={path}
    isDirectory={false}
    size={14}
    useCurrentColor
    className='mr-0.5 inline-block align-[-0.18em]'
  />
);

const MarkdownBrowserLinkIcon = () => (
  <EarthIcon
    size={14}
    aria-hidden='true'
    className='markdown-browser-link-icon mr-0.5 inline-block align-[-0.18em]'
  />
);

const VIDEO_RESOURCE_EXTENSION_RE = /\.(?:m4v|mov|mp4|ogg|ogv|webm)(?:$|[/?#&=])/i;
const ARCHIVE_FILE_EXTENSION_RE = /\.(?:zip|tar|gz|bz2|xz|7z|rar|tgz)$/i;

function isVideoResource(url: string): boolean {
  try {
    return VIDEO_RESOURCE_EXTENSION_RE.test(decodeURIComponent(url));
  } catch {
    return VIDEO_RESOURCE_EXTENSION_RE.test(url);
  }
}

const FILE_LINK_TELEMETRY_DEDUP_LIMIT = 256;
const reportedFileLinkTelemetryKeys = new Set<string>();

function reportFileLinkTelemetryOnce(key: string, report: () => void): void {
  if (reportedFileLinkTelemetryKeys.has(key)) return;
  if (reportedFileLinkTelemetryKeys.size >= FILE_LINK_TELEMETRY_DEDUP_LIMIT) {
    const oldestKey = reportedFileLinkTelemetryKeys.values().next().value;
    if (oldestKey !== undefined) reportedFileLinkTelemetryKeys.delete(oldestKey);
  }
  reportedFileLinkTelemetryKeys.add(key);
  report();
}

function pathOpenableKey(
  projectSource: ProjectSourceKind | undefined,
  projectId: number | undefined,
  workspaceId: string | undefined,
  filePath: string,
): string {
  return `${projectSource ?? 'local'}::${projectId ?? ''}::${workspaceId ?? ''}::${filePath}`;
}

function getPathOpenableCacheIdentity(origin: FileLinkOrigin): PathOpenableCacheIdentity {
  return {
    projectSource: origin.projectSource,
    projectId: origin.projectId,
    workspaceId: origin.probeWorkspaceId,
  };
}

export interface MarkdownComponentsOptions {
  onFileClick?: (fileName: string, startLine: number, endLine?: number) => void;
  /**
   * Original markdown source. When provided, bare filenames (e.g. `foo.ts`) appearing in
   * inline code can be resolved to an absolute path by looking up the nearest preceding
   * absolute directory/file path in the same source. A getter keeps renderer component
   * identities stable while streaming content changes.
   */
  markdownSource?: string | (() => string);
  knowledgeCitationDisplayMode?: 'expanded' | 'compact';
  codeBlockExpansion?: {
    get: (key: string) => boolean | undefined;
    set: (key: string, expanded: boolean) => void;
  };
}

interface PathContextEntry {
  offset: number;
  dir: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// File-link origin resolution
//
// Pipeline:
//   classifyMode  →  useFileLinkSource (FileLinkSource)  →  buildOrigin
//
// Three render contexts feed in:
//   - session       worker-session ChatMessage (trust ctx fully)
//   - manager-feed  Manager main feed / reply panel (synthetic project; pick
//                   a real project to drive probe + open)
//   - no-context    markdown rendered outside any ChatMessage (fall back to
//                   appController.activeProject only)
//
// `FileLinkSource` is a discriminated union so the "active vs fallback vs
// empty" axis is encoded in `kind` rather than a side-band boolean flag.
// `buildOrigin` is then a pure exhaustive switch with no branching inside.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Where does a markdown file link belong?
 *
 * - `workspaceId`      passed to `openFileIntent`; selects the editor surface.
 * - `probeWorkspaceId` passed to `checkPathType`; backend probe anchor.
 * - `projectId`        used by both probe and open.
 * - `basePath`         resolves relative paths (`./foo`, `src/bar.ts`); only
 *                      set when we have a project we can trust as the
 *                      relative-path root. Absolute / `~` paths ignore it.
 */
export interface FileLinkOrigin {
  workspaceId: string;
  servicesKey: string | undefined;
  probeWorkspaceId: string | undefined;
  projectId: number | undefined;
  projectSource: ProjectSourceKind | undefined;
  canOpenPathInSystem: boolean;
  basePath: string | undefined;
  fileTreeVisible: boolean | undefined;
  transport: Pick<ModelTransport, 'file'>;
}

/** A non-synthetic, non-manager project usable as a probe / open target. */
interface RealProject {
  id: number;
  sourceKind?: ProjectSourceKind;
  type?: string;
  path?: string;
  transport?: Pick<ModelTransport, 'file'>;
  activeWorkspace?: { id: string; key?: string; path?: string };
}

function canOpenProjectPathInSystem(project: Pick<RealProject, 'sourceKind' | 'type'>): boolean {
  return project.type !== 'remote';
}

type FileLinkMode = 'session' | 'manager-feed' | 'no-context';

/**
 * Per-render decision: which project drives this markdown file link, and
 * whether that project is the user's actual focus (active) or merely a
 * fallback we picked to keep absolute-path probes working.
 *
 * Encoding the active/fallback/empty axis in `kind` removes the need for a
 * separate `hasActiveRealProject` boolean threaded through helpers.
 */
type FileLinkSource =
  | { kind: 'session'; ctx: ChatMessageContextValue }
  | { kind: 'manager-active'; project: RealProject }
  | { kind: 'manager-fallback'; project: RealProject }
  | { kind: 'manager-empty' }
  | { kind: 'standalone-active'; project: RealProject }
  | { kind: 'standalone-empty' };

function assertNever(value: never): never {
  throw new Error(`Unexpected FileLinkSource: ${JSON.stringify(value)}`);
}

/** Narrow an `appController` project to `RealProject`, excluding the manager
 *  synthetic placeholder. Returns null otherwise. */
function asRealProject(project: unknown): RealProject | null {
  if (!project || typeof project !== 'object') return null;
  const p = project as RealProject;
  if (typeof p.id !== 'number') return null;
  const managerProjectId = appController.managerProject?.id;
  if (managerProjectId != null && p.id === managerProjectId) return null;
  return p;
}

/**
 * Pick a real project for Manager-feed probes. Order:
 *   1. `appController.activeProject`            → kind: manager-active
 *   2. `ctxProject` if it happens to be real    → kind: manager-active
 *   3. Any other non-manager project (fallback) → kind: manager-fallback
 */
function pickRealProject(
  ctxProject: ChatMessageContextValue['project'] | undefined,
): { project: RealProject; isActive: boolean } | null {
  const active = asRealProject(appController.activeProject);
  if (active) return { project: active, isActive: true };
  const fromCtx = asRealProject(ctxProject);
  if (fromCtx) return { project: fromCtx, isActive: true };
  const fallback = appController.projects.map(asRealProject).find(p => p != null);
  return fallback ? { project: fallback, isActive: false } : null;
}

/**
 * Authoritative manager check: does this ctx anchor to the manager
 * synthetic project? Sourced from the data model (`ctx.project.id`), so it
 * cannot be defeated by upstream wiring forgetting to set `managerMode`.
 */
function classifyMode(ctx: ChatMessageContextValue | null): FileLinkMode {
  if (!ctx) return 'no-context';
  // Defensive: upstream callers (e.g. MessageReplyPanel) sometimes build a
  // ChatMessageContextValue with `!`-asserted project/workspace that may be
  // undefined at the moment the panel mounts (manager session not yet bound
  // to a real workspace). Treat such ctx as no-context to keep markdown
  // rendering safe.
  if (!ctx.project || !ctx.workspace) return 'no-context';
  const managerProjectId = appController.managerProject?.id;
  const isManagerProject = managerProjectId != null && ctx.project?.id === managerProjectId;
  const declaredManager = ctx.managerMode === true || ctx.managerSession != null;
  // Be conservative: either signal triggers manager-feed.
  return isManagerProject || declaredManager ? 'manager-feed' : 'session';
}

/** Dev-only consistency self-check: surfaces upstream wiring bugs where the
 *  authoritative signal and the declared booleans disagree. */
function assertManagerSignalsConsistent(ctx: ChatMessageContextValue | null): void {
  if (!ctx) return;
  if (!ctx.project || !ctx.workspace) return;
  const managerProjectId = appController.managerProject?.id;
  const isManagerProject = managerProjectId != null && ctx.project?.id === managerProjectId;
  const declaredManager = ctx.managerMode === true || ctx.managerSession != null;
  if (isManagerProject !== declaredManager) {
    // eslint-disable-next-line no-console
    console.warn(
      '[FileLinkOrigin] manager signals disagree: isManagerProject=%s, declaredManager=%s',
      isManagerProject,
      declaredManager,
    );
  }
}

// ─── Origin builders (no branching inside) ───────────────────────────────────

const EMPTY_MANAGER_ORIGIN: FileLinkOrigin = {
  workspaceId: STANDALONE_WORKSPACE_ID,
  servicesKey: undefined,
  probeWorkspaceId: undefined,
  projectId: undefined,
  projectSource: undefined,
  canOpenPathInSystem: false,
  basePath: undefined,
  fileTreeVisible: false,
  transport: ipcService,
};

const EMPTY_STANDALONE_ORIGIN: FileLinkOrigin = {
  ...EMPTY_MANAGER_ORIGIN,
  fileTreeVisible: undefined,
};

function originFromCtx(ctx: ChatMessageContextValue): FileLinkOrigin {
  return {
    workspaceId: ctx.workspace?.id ?? STANDALONE_WORKSPACE_ID,
    servicesKey: ctx.workspace?.key,
    probeWorkspaceId: ctx.workspace?.id,
    projectId: ctx.project?.id,
    projectSource: ctx.project?.sourceKind,
    canOpenPathInSystem: ctx.project ? canOpenProjectPathInSystem(ctx.project) : false,
    basePath: ctx.workspace?.path ?? ctx.project?.path,
    fileTreeVisible: false,
    transport: ctx.project?.transport ?? ipcService,
  };
}

function originFromManager(project: RealProject, includeBasePath: boolean): FileLinkOrigin {
  const ws = project.activeWorkspace;
  return {
    // Always route Manager-feed file opens to the standalone editor surface.
    workspaceId: STANDALONE_WORKSPACE_ID,
    servicesKey: undefined,
    probeWorkspaceId: ws?.id,
    projectId: project.id,
    projectSource: project.sourceKind,
    canOpenPathInSystem: canOpenProjectPathInSystem(project),
    // Only trust the project as a relative-path root when it's the user's
    // actual focus, not a fallback chosen to keep absolute-path probes alive.
    basePath: includeBasePath ? (ws?.path ?? project.path) : undefined,
    fileTreeVisible: false,
    transport: project.transport ?? ipcService,
  };
}

function originFromStandalone(project: RealProject): FileLinkOrigin {
  const ws = project.activeWorkspace;
  return {
    workspaceId: ws?.id ?? STANDALONE_WORKSPACE_ID,
    servicesKey: ws?.key,
    probeWorkspaceId: ws?.id,
    projectId: project.id,
    projectSource: project.sourceKind,
    canOpenPathInSystem: canOpenProjectPathInSystem(project),
    basePath: ws?.path ?? project.path,
    fileTreeVisible: undefined,
    transport: project.transport ?? ipcService,
  };
}

function buildOrigin(source: FileLinkSource): FileLinkOrigin {
  switch (source.kind) {
    case 'session':
      return originFromCtx(source.ctx);
    case 'manager-active':
      return originFromManager(source.project, true);
    case 'manager-fallback':
      return originFromManager(source.project, false);
    case 'manager-empty':
      return EMPTY_MANAGER_ORIGIN;
    case 'standalone-active':
      return originFromStandalone(source.project);
    case 'standalone-empty':
      return EMPTY_STANDALONE_ORIGIN;
    default:
      return assertNever(source);
  }
}

// ─── Hook layer ──────────────────────────────────────────────────────────────

function isSourceEqual(a: FileLinkSource, b: FileLinkSource): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'session':
      return a.ctx === (b as typeof a).ctx;
    case 'manager-active':
    case 'manager-fallback':
    case 'standalone-active':
      return (
        a.project.id === (b as typeof a).project.id &&
        a.project.sourceKind === (b as typeof a).project.sourceKind
      );
    case 'manager-empty':
    case 'standalone-empty':
      return true;
    default:
      return assertNever(a);
  }
}

/**
 * Resolve the discriminated `FileLinkSource` for the current render context.
 * Reactive to active-project changes when in Manager-feed mode (so switching
 * projects re-drives the probe + open).
 */
function useFileLinkSource(): FileLinkSource {
  const ctx = useContext(ChatMessageContext);
  const mode = classifyMode(ctx);
  const sessionSource = useMemo<FileLinkSource | null>(
    () => (ctx ? { kind: 'session', ctx } : null),
    [ctx],
  );
  const standaloneProject = asRealProject(appController.activeProject);
  const standaloneSource = useMemo<FileLinkSource>(
    () =>
      standaloneProject
        ? { kind: 'standalone-active', project: standaloneProject }
        : { kind: 'standalone-empty' },
    [standaloneProject],
  );

  if (process.env.NODE_ENV !== 'production') {
    assertManagerSignalsConsistent(ctx);
  }

  // Manager-feed: subscribe to picked-project changes via mobx reaction.
  const computeManagerSource = useCallback((): FileLinkSource => {
    const picked = pickRealProject(ctx?.project);
    if (!picked) return { kind: 'manager-empty' };
    return picked.isActive
      ? { kind: 'manager-active', project: picked.project }
      : { kind: 'manager-fallback', project: picked.project };
  }, [ctx]);

  const [managerSource, setManagerSource] = useState<FileLinkSource>(computeManagerSource);
  const managerSourceRef = useRef(managerSource);
  managerSourceRef.current = managerSource;

  useEffect(() => {
    if (mode !== 'manager-feed') return;
    const disposer = reaction(
      computeManagerSource,
      next => {
        if (!isSourceEqual(managerSourceRef.current, next)) {
          setManagerSource(next);
        }
      },
      { fireImmediately: true },
    );
    return disposer;
  }, [computeManagerSource, mode]);

  switch (mode) {
    case 'session': {
      if (!sessionSource) throw new Error('Session file-link source requires chat context');
      return sessionSource;
    }
    case 'manager-feed':
      return managerSource;
    case 'no-context': {
      return standaloneSource;
    }
  }
}

// Source kinds where the probe origin was picked by fallback/emptiness rather
// than a real binding to the project that produced the link. This is the
// scenario behind manager-feed file links staying non-clickable even when
// the target file genuinely exists (see the cross-project link
// investigation).
const UNBOUND_FILE_LINK_SOURCE_KINDS = new Set<FileLinkSource['kind']>([
  'manager-fallback',
  'manager-empty',
  'standalone-empty',
]);

interface FileLinkOriginResolver {
  resolveOrigin: () => FileLinkOrigin;
  sourceKind: FileLinkSource['kind'];
}

function useFileLinkOriginResolver(): FileLinkOriginResolver {
  const source = useFileLinkSource();
  const origin = useMemo(() => buildOrigin(source), [source]);

  return useMemo(
    () => ({
      resolveOrigin: () => origin,
      sourceKind: source.kind,
    }),
    [origin, source.kind],
  );
}

const BARE_FILE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|json|md|mdx|py|rs|go|java|kt|swift|c|h|cc|cpp|hpp|cs|css|scss|sass|less|html|htm|vue|svelte|astro|yml|yaml|toml|ini|xml|sh|bash|zsh|fish|sql|graphql|proto|env|lock|txt|log)$/i;

function buildPathContext(source: string): PathContextEntry[] {
  const re = /(?:[a-zA-Z]:[\\/]|\/)[^\s)、，。；'"`*\][]+/g;
  const result: PathContextEntry[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    // Skip URL schemes like `http://`, `https://`: a single-letter drive
    // prefix preceded by ASCII letters is actually the tail of a scheme
    // (e.g. `p://` from `http://`), not a Windows drive.
    const prevCh = source[m.index - 1];
    if (prevCh && /[a-zA-Z]/.test(prevCh)) continue;
    const p = m[0].replace(/[.,;:]+$/, '');
    let dir = '';
    if (p.endsWith('/') || p.endsWith('\\')) {
      dir = p.replace(/[/\\]+$/, '');
    } else {
      const idx = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
      const lastSeg = idx >= 0 ? p.slice(idx + 1) : p;
      // If last segment has no extension, treat the whole path as a directory
      if (!/\.[a-zA-Z0-9]+$/.test(lastSeg)) {
        dir = p;
      } else if (idx > 0) {
        dir = p.slice(0, idx);
      }
    }
    if (dir) result.push({ offset: m.index, dir });
  }
  return result;
}

function findNearestDir(ctx: PathContextEntry[], offset: number): string | undefined {
  for (let i = ctx.length - 1; i >= 0; i--) {
    if (ctx[i].offset < offset) return ctx[i].dir;
  }
  for (let i = 0; i < ctx.length; i++) {
    if (ctx[i].offset >= offset) return ctx[i].dir;
  }
  return undefined;
}

/**
 * Normalize a markdown-typed file reference (absolute / `~` / relative / bare)
 * against the chosen base path. Falls back to returning the original text when
 * nothing useful can be derived.
 */
async function resolveFilePath(
  rawText: string,
  origin: FileLinkOrigin,
  meta: {
    isAbsolute: boolean;
    isHome: boolean;
    isRelative: boolean;
    isBareFilename: boolean;
    bareDir?: string;
  },
): Promise<string> {
  const { isAbsolute, isHome, isRelative, isBareFilename, bareDir } = meta;
  if (isAbsolute) return rawText;

  if (isHome) {
    if (origin.projectId == null) return rawText;
    try {
      const home = await origin.transport.file.getHomeDir(origin.projectId);
      if (home) {
        return `${home.replace(/[/\\]$/, '')}${rawText.slice(1)}`;
      }
    } catch {
      // fall through
    }
    return rawText;
  }

  if (isRelative && origin.basePath) {
    const normalizedBase = origin.basePath.replace(/[/\\]$/, '');
    const baseTail = normalizedBase.split(/[/\\]/).pop() ?? '';
    const relText = rawText.replace(/^\.\//, '');
    const relSegments = relText.split('/');
    // If the first segment of the relative path duplicates the base directory
    // name (e.g. base=`.../test2` and text=`test2/foo.html`), drop the
    // duplicated leading segment to avoid `.../test2/test2/foo.html`.
    const dedupedRel =
      baseTail && relSegments.length > 1 && relSegments[0] === baseTail
        ? relSegments.slice(1).join('/')
        : relText;
    return `${normalizedBase}/${dedupedRel}`;
  }

  if (isBareFilename && bareDir) {
    return `${bareDir.replace(/[/\\]$/, '')}/${rawText}`;
  }

  return rawText;
}

interface InlineFilePathCodeProps {
  text: string;
  bareDir?: string;
  isAbsolute: boolean;
  isHome: boolean;
  isRelative: boolean;
  isBareFilename: boolean;
}

const InlineFilePathCode: React.FC<InlineFilePathCodeProps> = ({
  text,
  bareDir,
  isAbsolute,
  isHome,
  isRelative,
  isBareFilename,
}) => {
  const { resolveOrigin } = useFileLinkOriginResolver();
  // Seed from cache so re-mounts during streaming don't flash back to "no
  // underline" while waiting for the IPC probe to re-resolve.
  const [isOpenable, setIsOpenable] = useState(() => {
    const origin = resolveOrigin();
    if (origin.projectId == null) return false;
    return getCachedPathOpenability(getPathOpenableCacheIdentity(origin), text) ?? false;
  });

  useEffect(() => {
    let disposed = false;
    void (async () => {
      const origin = resolveOrigin();
      if (origin.projectId == null) {
        if (!disposed) setIsOpenable(false);
        return;
      }
      const projectId = origin.projectId;
      try {
        const resolvedPath = await resolveFilePath(text, origin, {
          isAbsolute,
          isHome,
          isRelative,
          isBareFilename,
          bareDir,
        });
        const cacheIdentity = getPathOpenableCacheIdentity(origin);
        const cached =
          getCachedPathOpenability(cacheIdentity, resolvedPath) ??
          getCachedPathOpenability(cacheIdentity, text);
        if (cached !== undefined && !disposed) {
          // Apply cached value immediately to avoid a flicker; still revalidate
          // unresolved entries so files created later can become clickable.
          setIsOpenable(cached);
        }
        if (cached !== undefined) return;
        const pathType = await probePathTypeWithCache({
          identity: cacheIdentity,
          filePath: resolvedPath,
          checkPathType: () =>
            origin.transport.file.checkPathType(projectId, resolvedPath, origin.probeWorkspaceId),
        });
        const next = pathType !== null;
        // Keep both aliases. Streaming Markdown moves content from its live
        // subtree to a committed block, which remounts this component with
        // the raw relative path before the async resolver runs again.
        cachePathOpenability(cacheIdentity, [text, resolvedPath], next);
        if (pathType) cachePathType(cacheIdentity, [text, resolvedPath], pathType);
        if (!disposed) setIsOpenable(prev => (prev === next ? prev : next));
      } catch {
        // leave as not openable
      }
    })();
    return () => {
      disposed = true;
    };
  }, [resolveOrigin, text, bareDir, isAbsolute, isHome, isRelative, isBareFilename]);

  const onClick = useCallback(async () => {
    const origin = resolveOrigin();
    const resolvedPath = await resolveFilePath(text, origin, {
      isAbsolute,
      isHome,
      isRelative,
      isBareFilename,
      bareDir,
    });
    if (await openPathInSystemIfNeeded(resolvedPath, origin)) {
      return;
    }
    await openFileIntent({
      workspaceId: origin.workspaceId,
      servicesKey: origin.servicesKey,
      projectId: origin.projectId,
      projectSource: origin.projectSource,
      filePath: resolvedPath,
      workspacePath: origin.basePath,
      delegateSystemOpen: false,
      fileTreeVisible: origin.fileTreeVisible,
    });
  }, [resolveOrigin, text, bareDir, isAbsolute, isHome, isRelative, isBareFilename]);

  if (!isOpenable) {
    return <code className={INLINE_CODE_CLASS_NAME}>{text}</code>;
  }

  return (
    <span className={CLICKABLE_INLINE_FILE_PATH_CLASS_NAME} onClick={onClick}>
      <MarkdownFileLinkIcon path={text} />
      {text}
    </span>
  );
};

interface InlineBareFileSpanProps {
  text: string;
  resolvedPath: string;
}

const InlineBareFileSpan: React.FC<InlineBareFileSpanProps> = ({ text, resolvedPath }) => {
  const { resolveOrigin } = useFileLinkOriginResolver();
  const [isOpenable, setIsOpenable] = useState(() => {
    const origin = resolveOrigin();
    return getCachedPathOpenability(getPathOpenableCacheIdentity(origin), resolvedPath) ?? false;
  });

  useEffect(() => {
    let disposed = false;
    void (async () => {
      const origin = resolveOrigin();
      if (origin.projectId == null) {
        if (!disposed) setIsOpenable(false);
        return;
      }
      const projectId = origin.projectId;
      try {
        const cacheIdentity = getPathOpenableCacheIdentity(origin);
        const cached = getCachedPathOpenability(cacheIdentity, resolvedPath);
        if (cached !== undefined) {
          if (!disposed) setIsOpenable(cached);
          return;
        }
        const pathType = await probePathTypeWithCache({
          identity: cacheIdentity,
          filePath: resolvedPath,
          checkPathType: () =>
            origin.transport.file.checkPathType(projectId, resolvedPath, origin.probeWorkspaceId),
        });
        const next = pathType !== null;
        cachePathOpenability(cacheIdentity, [resolvedPath], next);
        if (pathType) cachePathType(cacheIdentity, [resolvedPath], pathType);
        if (!disposed) setIsOpenable(prev => (prev === next ? prev : next));
      } catch {
        // leave as not openable
      }
    })();
    return () => {
      disposed = true;
    };
  }, [resolveOrigin, resolvedPath]);

  const onClick = useCallback(async () => {
    const origin = resolveOrigin();
    if (await openPathInSystemIfNeeded(resolvedPath, origin)) {
      return;
    }
    await openFileIntent({
      workspaceId: origin.workspaceId,
      servicesKey: origin.servicesKey,
      projectId: origin.projectId,
      projectSource: origin.projectSource,
      filePath: resolvedPath,
      workspacePath: origin.basePath,
      delegateSystemOpen: false,
      fileTreeVisible: origin.fileTreeVisible,
    });
  }, [resolveOrigin, resolvedPath]);

  if (!isOpenable) {
    return <>{text}</>;
  }

  return (
    <Tooltip
      content={<span className='block max-w-[300px] break-all'>{resolvedPath}</span>}
      delay={300}
    >
      <span
        className={`cursor-pointer break-words ${MARKDOWN_LINK_COLOR_CLASS_NAME} ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`}
        onClick={onClick}
      >
        <MarkdownFileLinkIcon path={resolvedPath} />
        {text}
      </span>
    </Tooltip>
  );
};

function createCodeComponent(getPathContext: () => PathContextEntry[]) {
  return ({ children, className, node }: any) => {
    const insideLink = useContext(InsideMarkdownLinkContext);
    const language = extractMarkdownCodeLanguage(className);
    const isInline =
      !language && typeof children === 'string' && !children.includes('\n');

    if (isInline) {
      const text = children as string;

      // Inside a markdown link the outer anchor owns all interaction and link
      // styling; render as plain monospace text (no pill background, no own
      // color) so it visually inherits the link's blue + hover-underline
      // instead of stacking a gray highlight on top of the link.
      if (insideLink) {
        return (
          <span className='font-sans [overflow-wrap:anywhere] [word-break:break-word]'>
            {text}
          </span>
        );
      }

      // URL inside inline code: render as a plain blue link without the code
      // pill background. GFM autolink ignores content inside <code>, so bare
      // URLs wrapped in backticks would otherwise be plain, non-clickable
      // text. Use the system browser so links share its authenticated session.
      if (/^https?:\/\/\S+$/.test(text)) {
        const openExternal = (e: React.MouseEvent) => {
          e.preventDefault();
          void ipcService.file.openExternal(text).catch(() => {
            toastController.error({
              title: t`Failed to open link`,
              description: t`Unable to open this link`,
            });
          });
        };
        return (
          <a
            href={text}
            onClick={openExternal}
            className={`cursor-pointer ${MARKDOWN_LINK_COLOR_CLASS_NAME} [overflow-wrap:anywhere] [word-break:break-word] ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`}
          >
            <MarkdownBrowserLinkIcon />
            {text}
          </a>
        );
      }

      const hasExt = /\.[a-zA-Z0-9]+$/.test(text);
      const isAbsolute = text.startsWith('/') || /^[a-zA-Z]:[/\\]/.test(text);
      const isHome = text.startsWith('~/') || text === '~';
      const isRelative =
        !isAbsolute &&
        !isHome &&
        (text.startsWith('./') || text.startsWith('../') || /^[\w.-]+(\/[\w.-]+)+$/.test(text));
      const isBareFilename =
        !isAbsolute &&
        !isHome &&
        !isRelative &&
        hasExt &&
        !text.includes('/') &&
        !text.includes('\\') &&
        BARE_FILE_EXT.test(text);

      let bareDir: string | undefined;
      if (isBareFilename) {
        const offset = node?.position?.start?.offset ?? 0;
        bareDir = findNearestDir(getPathContext(), offset);
      }

      const isFilePath =
        hasExt && (isAbsolute || isHome || isRelative || (isBareFilename && !!bareDir));

      if (isFilePath) {
        return (
          <InlineFilePathCode
            text={text}
            bareDir={bareDir}
            isAbsolute={isAbsolute}
            isHome={isHome}
            isRelative={isRelative}
            isBareFilename={isBareFilename}
          />
        );
      }

      return <code className={INLINE_CODE_CLASS_NAME}>{text}</code>;
    }

    return <code className='font-mono'>{children}</code>;
  };
}

function createPreComponent(options?: MarkdownComponentsOptions) {
  return ({ children, ...props }: any) => {
    const childArray = React.Children.toArray(children);
    const codeElement = childArray[0] as React.ReactElement | undefined;

    if (!codeElement || !React.isValidElement(codeElement)) {
      return <pre {...props}>{children}</pre>;
    }

    const codeProps = codeElement.props as any;
    const codeClassName = codeProps?.className || '';
    const rawLanguage =
      extractMarkdownCodeLanguage(codeClassName) ?? 'plaintext';
    const rawChildren = codeProps?.children;
    const codeString =
      typeof rawChildren === 'string'
        ? rawChildren
        : Array.isArray(rawChildren)
          ? rawChildren.join('')
          : rawChildren?.[0] || '';

    const lineRangeMatch = /^(\d+):(\d+):(.+)$/.exec(rawLanguage);
    const langFileMatch = /^([\w+-]+):(.+)$/.exec(rawLanguage);
    let language = rawLanguage;
    let displayLabel = rawLanguage;
    let onLabelClick: (() => void) | undefined;

    if (lineRangeMatch) {
      const startLine = parseInt(lineRangeMatch[1], 10);
      const endLine = parseInt(lineRangeMatch[2], 10);
      const fileName = lineRangeMatch[3];
      const ext = fileName.split('.').pop() || 'plaintext';
      language = ext;
      displayLabel = `${fileName}:${startLine}-${endLine}`;

      if (options?.onFileClick) {
        onLabelClick = () => options.onFileClick!(fileName, startLine, endLine);
      }
    } else if (langFileMatch) {
      language = langFileMatch[1];
      displayLabel = langFileMatch[2];
    }

    if (language === 'mermaid') {
      return <MermaidBlock code={codeString} />;
    }

    const expansionKey = createCodeBlockExpansionKey(language, displayLabel, codeString);

    return (
      <CodeBlock
        className='w-full overflow-x-auto px-4 pb-4 pt-2 text-[13px]'
        code={codeString}
        language={language}
        displayLabel={displayLabel}
        onLabelClick={onLabelClick}
        toolbar
        wrap
        initialExpanded={expansionKey ? options?.codeBlockExpansion?.get(expansionKey) : undefined}
        onExpandedChange={
          expansionKey && options?.codeBlockExpansion
            ? expanded => options.codeBlockExpansion?.set(expansionKey, expanded)
            : undefined
        }
      />
    );
  };
}

const CODE_BLOCK_EXPANSION_ANCHOR_LINES = 3;
const CODE_BLOCK_EXPANSION_ANCHOR_LENGTH = 256;

function createCodeBlockExpansionKey(
  language: string,
  displayLabel: string,
  code: string,
): string | undefined {
  if (!code) return undefined;

  const lines = code.split('\n');
  const completedLines = lines.slice(
    0,
    Math.min(CODE_BLOCK_EXPANSION_ANCHOR_LINES, Math.max(0, lines.length - 1)),
  );
  const anchor = (completedLines.length > 0 ? completedLines.join('\n') : code).slice(
    0,
    CODE_BLOCK_EXPANSION_ANCHOR_LENGTH,
  );

  return anchor ? `${language}\u0000${displayLabel}\u0000${anchor}` : undefined;
}

const BARE_FILE_INLINE_RE =
  /\b[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|mdx|py|rs|go|java|kt|swift|c|h|cc|cpp|hpp|cs|css|scss|sass|less|html|htm|vue|svelte|astro|yml|yaml|toml|ini|xml|sh|bash|zsh|fish|sql|graphql|proto|env|lock|txt|log)\b/g;

// Matches a path-like token in plain prose:
//   - POSIX absolute       /Users/foo/bar.ext
//   - Windows absolute     C:\path\to\file.ext  /  C:/path/to/file.ext
//   - Home-relative        ~/path/to/file.ext
//   - Explicit relative    ./foo.ext  ../foo/bar.ext
// We deliberately stop at whitespace and common punctuation (incl. CJK).
const PATH_LIKE_TOKEN_RE = /(?:[a-zA-Z]:[\\/]|\/|~\/|\.{1,2}\/)[^\s、，。；：'"`*\][)（）]+/g;

function classifyPathToken(text: string): {
  isAbsolute: boolean;
  isHome: boolean;
  isRelative: boolean;
} {
  const isAbsolute = text.startsWith('/') || /^[a-zA-Z]:[/\\]/.test(text);
  const isHome = text.startsWith('~/');
  const isRelative = !isAbsolute && !isHome && (text.startsWith('./') || text.startsWith('../'));
  return { isAbsolute, isHome, isRelative };
}

function renderChildrenWithBareFiles(children: any, pathContext: PathContextEntry[]): any {
  const arr = React.Children.toArray(children);
  return arr.map((child, idx) => {
    if (typeof child !== 'string') return child;
    const text = child;

    // Collect matches from both regexes, sort by position, drop overlaps
    type Hit =
      | {
          kind: 'path';
          start: number;
          end: number;
          matched: string;
          isAbsolute: boolean;
          isHome: boolean;
          isRelative: boolean;
        }
      | { kind: 'bare'; start: number; end: number; matched: string };
    const hits: Hit[] = [];

    PATH_LIKE_TOKEN_RE.lastIndex = 0;
    let pm: RegExpExecArray | null;
    while ((pm = PATH_LIKE_TOKEN_RE.exec(text))) {
      // Skip false-positive Windows drive matches that are really URL
      // scheme tails (e.g. the `p:/` inside `http://`).
      const prevCh = text[pm.index - 1];
      if (prevCh && /[a-zA-Z]/.test(prevCh)) continue;
      // Trim trailing punctuation that the char-class above didn't strip
      // (e.g. period at end of sentence).
      const raw = pm[0].replace(/[.,;:!?)]+$/, '');
      // Require an extension somewhere -- avoid linkifying bare directories
      if (!/\.[a-zA-Z0-9]+($|\/)/.test(raw)) continue;
      const meta = classifyPathToken(raw);
      hits.push({
        kind: 'path',
        start: pm.index,
        end: pm.index + raw.length,
        matched: raw,
        ...meta,
      });
    }

    if (pathContext.length) {
      BARE_FILE_INLINE_RE.lastIndex = 0;
      let bm: RegExpExecArray | null;
      while ((bm = BARE_FILE_INLINE_RE.exec(text))) {
        const matchStart = bm.index;
        const matched = bm[0];
        const prevCh = text[matchStart - 1];
        if (prevCh === '/' || prevCh === '\\') continue;
        hits.push({
          kind: 'bare',
          start: matchStart,
          end: matchStart + matched.length,
          matched,
        });
      }
    }

    if (hits.length === 0) return child;

    hits.sort((a, b) => a.start - b.start);
    const filtered: Hit[] = [];
    let lastEnd = -1;
    for (const h of hits) {
      if (h.start < lastEnd) continue; // skip overlapped (path tokens win since they sort first)
      filtered.push(h);
      lastEnd = h.end;
    }

    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const h of filtered) {
      if (h.start > cursor) parts.push(text.slice(cursor, h.start));
      if (h.kind === 'path') {
        parts.push(
          <InlineFilePathCode
            key={`pth-${idx}-${h.start}`}
            text={h.matched}
            isAbsolute={h.isAbsolute}
            isHome={h.isHome}
            isRelative={h.isRelative}
            isBareFilename={false}
          />,
        );
      } else {
        const dir = pathContext[0]?.dir;
        if (!dir) {
          parts.push(h.matched);
        } else {
          const resolved = `${dir.replace(/[/\\]$/, '')}/${h.matched}`;
          parts.push(
            <InlineBareFileSpan
              key={`bf-${idx}-${h.start}`}
              text={h.matched}
              resolvedPath={resolved}
            />,
          );
        }
      }
      cursor = h.end;
    }
    if (cursor < text.length) parts.push(text.slice(cursor));
    return <React.Fragment key={`bf-frag-${idx}`}>{parts}</React.Fragment>;
  });
}

export function createMarkdownComponents(options?: MarkdownComponentsOptions): Partial<Components> {
  let cachedSource: string | undefined;
  let cachedPathContext: PathContextEntry[] = [];
  const getPathContext = () => {
    const source =
      typeof options?.markdownSource === 'function'
        ? options.markdownSource()
        : options?.markdownSource;
    if (source !== cachedSource) {
      cachedSource = source;
      cachedPathContext = source ? buildPathContext(source) : [];
    }
    return cachedPathContext;
  };

  return {
    ...markdownComponents,
    pre: createPreComponent(options),
    code: createCodeComponent(getPathContext),
    a: ({ children, href, title }) => (
      <MarkdownLink
        href={href}
        title={title}
        knowledgeCitationDisplayMode={options?.knowledgeCitationDisplayMode}
      >
        {children}
      </MarkdownLink>
    ),
    p: ({ children, className, node, ...props }: any) => {
      const Tag = hasBlockKnowledgeCitation(node) ? 'div' : 'p';
      const visibleChildren = suppressKnowledgeCitationCardSeparators(children);
      return (
        <Tag
          {...props}
          className={mergeMarkdownClassNames(MARKDOWN_PARAGRAPH_CLASS_NAME, className)}
        >
          {renderChildrenWithBareFiles(visibleChildren, getPathContext())}
        </Tag>
      );
    },
    li: ({ children, className, node: _node, ...props }: any) => (
      <li {...props} className={markdownListItemClassName(className)}>
        {renderChildrenWithBareFiles(children, getPathContext())}
      </li>
    ),
  };
}

// Hrefs handled by always-underlined branches in MarkdownAnchor (URL / anchor /
// mailto). Other hrefs are treated as file paths and probed before underlining.
function isAlwaysOpenableHref(href: string): boolean {
  return (
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('#') ||
    href.startsWith('mailto:') ||
    href.startsWith('verdent-preview://') ||
    isAllowedExternalAppLink(href)
  );
}

export function resolveCloudWorkspaceFilePath(
  filePath: string,
  workspacePath: string,
): string {
  if (!filePath.startsWith('/') || isSubPath(filePath, workspacePath)) {
    return filePath;
  }
  const workspaceDirectoryName = workspacePath
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .split('/')
    .filter(Boolean)
    .pop();
  if (!workspaceDirectoryName) {
    return filePath;
  }
  const normalizedFilePath = filePath.replace(/\\/g, '/');
  const workspaceDirectoryMarker = `/${workspaceDirectoryName}/`;
  const markerIndex = normalizedFilePath.lastIndexOf(workspaceDirectoryMarker);
  if (markerIndex === -1) {
    return filePath;
  }
  return joinPathSegments(
    workspacePath,
    normalizedFilePath.slice(markerIndex + workspaceDirectoryMarker.length),
  );
}

export async function resolveFileHref(href: string, origin: FileLinkOrigin): Promise<string> {
  // Strip `file://` (incl. `file://localhost/`) before any other handling so
  // that pre-flight existence probes and downstream openFileIntent both see
  // a real filesystem path rather than the URI form.
  const fromUri = normalizeFileUri(href);
  let filePath = fromUri;
  try {
    filePath = decodeURI(fromUri);
  } catch {
    filePath = fromUri;
  }
  if (
    (filePath === '~' || filePath.startsWith('~/') || filePath.startsWith('~\\')) &&
    origin.projectId != null
  ) {
    try {
      const home = await origin.transport.file.getHomeDir(origin.projectId);
      if (home) {
        const trimmedHome = home.replace(/[/\\]$/, '');
        filePath = filePath === '~' ? trimmedHome : `${trimmedHome}${filePath.slice(1)}`;
      }
    } catch {
      // keep original filePath
    }
  }

  // Resolve workspace-relative hrefs (e.g. `src/a.ts`, `./foo.md`) against
  // the chat context's basePath so the existence probe and click handler
  // operate on the same absolute path. Otherwise the backend probe falls
  // back to project.path, which can mismatch worktree-based workspaces.
  const isAbsolute = filePath.startsWith('/') || /^[a-zA-Z]:[/\\]/.test(filePath);
  if (!isAbsolute && origin.basePath && filePath && !filePath.startsWith('~')) {
    const normalizedBase = origin.basePath.replace(/[/\\]$/, '');
    const rel = filePath.replace(/^\.\//, '');
    filePath = `${normalizedBase}/${rel}`;
  }
  return filePath;
}

async function openPathInSystemIfNeeded(
  filePath: string,
  origin: FileLinkOrigin,
): Promise<boolean> {
  if (origin.projectId == null || !origin.canOpenPathInSystem) return false;
  const isAbsolutePath =
    filePath.startsWith('/') || filePath.startsWith('\\\\') || /^[a-zA-Z]:[/\\]/.test(filePath);
  if (!isAbsolutePath) return false;
  try {
    const pathType = await origin.transport.file.checkPathType(
      origin.projectId,
      filePath,
      origin.probeWorkspaceId,
    );
    if (pathType == null) return false;
    if (pathType !== 'directory' && !ARCHIVE_FILE_EXTENSION_RE.test(filePath)) return false;
    const result = await ipcService.file.openPath(filePath);
    return result.success;
  } catch {
    return false;
  }
}

interface OpenabilityUpdate {
  isOpenable?: boolean;
  pathType?: OpenablePathType;
}

interface FileLinkProbeOptions {
  sourceKind: FileLinkSource['kind'];
  isCancelled: () => boolean;
}

function reportUnboundFileLinkOrigin(sourceKind: FileLinkSource['kind'], origin: FileLinkOrigin): void {
  if (!UNBOUND_FILE_LINK_SOURCE_KINDS.has(sourceKind)) return;
  const key = `unbound_source::${sourceKind}::${origin.projectSource ?? 'local'}::${origin.projectId ?? ''}`;
  reportFileLinkTelemetryOnce(key, () => {
    telemetry.warn('filelink_origin_unbound_source', {
      sourceKind,
      projectId: origin.projectId ?? null,
      projectSource: origin.projectSource ?? null,
    });
  });
}

async function probeMarkdownAnchorOpenability(
  href: string,
  origin: FileLinkOrigin,
  options: FileLinkProbeOptions,
  onUpdate: (update: OpenabilityUpdate) => void,
): Promise<void> {
  reportUnboundFileLinkOrigin(options.sourceKind, origin);
  if (origin.projectId == null) {
    const key = `no_project::${origin.projectSource ?? 'local'}::${href}`;
    reportFileLinkTelemetryOnce(key, () => {
      telemetry.warn('filelink_probe_not_openable', {
        reason: 'no_project_id',
        href,
        projectSource: origin.projectSource ?? null,
      });
    });
    onUpdate({ isOpenable: false });
    return;
  }
  const projectId = origin.projectId;
  try {
    const filePath = await resolveFileHref(href, origin);
    const cacheIdentity = getPathOpenableCacheIdentity(origin);
    const cached =
      getCachedPathOpenability(cacheIdentity, filePath) ??
      getCachedPathOpenability(cacheIdentity, href);
    const cachedType =
      getCachedPathType(cacheIdentity, filePath) ??
      getCachedPathType(cacheIdentity, href);
    if (cached !== undefined) onUpdate({ isOpenable: cached });
    if (cachedType !== undefined) onUpdate({ pathType: cachedType });
    if (cached === true && cachedType !== undefined) return;

    if (options.isCancelled()) return;
    const pathType = await probePathTypeWithCache({
      identity: cacheIdentity,
      filePath,
      checkPathType: () =>
        origin.transport.file.checkPathType(projectId, filePath, origin.probeWorkspaceId),
    });
    if (options.isCancelled()) return;
    const isOpenable = pathType !== null;
    cachePathOpenability(cacheIdentity, [href, filePath], isOpenable);
    if (pathType) cachePathType(cacheIdentity, [href, filePath], pathType);
    // The reverse (isOpenable === true) is the expected/normal outcome and
    // is intentionally not reported to avoid telemetry volume; only the
    // final failure after the bounded retries is diagnostically useful (e.g.
    // cross-project manager-feed links, remote-project probe misrouting).
    // Deduped per (origin, file path), since streaming re-mounts can re-run
    // this probe many times.
    if (!isOpenable) {
      const key = `check_path_type_null::${pathOpenableKey(
        cacheIdentity.projectSource,
        cacheIdentity.projectId,
        cacheIdentity.workspaceId,
        filePath,
      )}`;
      reportFileLinkTelemetryOnce(key, () => {
        telemetry.warn('filelink_probe_not_openable', {
          reason: 'check_path_type_null',
          href,
          filePath,
          projectId: origin.projectId,
          projectSource: origin.projectSource ?? null,
          probeWorkspaceId: origin.probeWorkspaceId ?? null,
        });
      });
    }
    onUpdate({ isOpenable, pathType });
  } catch (err) {
    const errorStage = err instanceof Error ? 'probe' : 'unknown';
    const key = `probe_exception::${origin.projectSource ?? 'local'}::${origin.projectId ?? ''}::${href}::${errorStage}`;
    reportFileLinkTelemetryOnce(key, () => {
      telemetry.error('filelink_probe_exception', {
        errorStage,
        href,
        projectId: origin.projectId,
        projectSource: origin.projectSource ?? null,
      });
    });
    // leave as not openable
  }
}

const MarkdownAnchor: React.FC<{
  children: React.ReactNode;
  href?: string;
  title?: string;
  knowledgeCitationDisplayMode?: 'expanded' | 'compact';
}> = ({
  children,
  href,
  title,
  knowledgeCitationDisplayMode = 'expanded',
}) => {
  const { resolveOrigin, sourceKind } = useFileLinkOriginResolver();
  const knowledgeCitationContext = decodeKnowledgeCitationContextTitle(title);
  const knowledgeCitationKind = classifyKnowledgeCitationHref(href) ??
    knowledgeCitationContext?.provider ?? null;
  // Probe whether non-URL hrefs actually resolve to a file/directory; mirror
  // the My Creations card pattern (ArtifactsTab uses getFileStat) so we only
  // underline links that can really be opened.
  const isAlwaysOpenable = Boolean(knowledgeCitationKind) || (!!href && isAlwaysOpenableHref(href));
  const [isOpenable, setIsOpenable] = useState<boolean>(() => {
    if (isAlwaysOpenable) return true;
    if (!href) return false;
    // Best-effort cache seed: the real cache key uses the post-resolve path,
    // but seeding by raw href still catches the common case of absolute paths
    // and avoids the underline flicker on stream-driven re-mounts. Effect
    // below revalidates with the resolved path.
    const origin = resolveOrigin();
    if (origin.projectId == null) return false;
    return getCachedPathOpenability(getPathOpenableCacheIdentity(origin), href) ?? false;
  });
  const [openablePathType, setOpenablePathType] = useState<OpenablePathType>(() => {
    if (!href) return null;
    if (href.startsWith('verdent-preview://')) return 'file';
    if (isAlwaysOpenable) return null;
    const origin = resolveOrigin();
    if (origin.projectId == null) return null;
    return getCachedPathType(getPathOpenableCacheIdentity(origin), href) ?? null;
  });

  useEffect(() => {
    if (!href || isAlwaysOpenable) {
      setIsOpenable(isAlwaysOpenable);
      setOpenablePathType(href?.startsWith('verdent-preview://') ? 'file' : null);
      return;
    }
    let disposed = false;
    const origin = resolveOrigin();
    void probeMarkdownAnchorOpenability(
      href,
      origin,
      {
        sourceKind,
        isCancelled: () => disposed,
      },
      update => {
        if (disposed) return;
        const nextOpenable = update.isOpenable;
        if (nextOpenable !== undefined) {
          setIsOpenable(previous => (previous === nextOpenable ? previous : nextOpenable));
        }
        if (update.pathType !== undefined) setOpenablePathType(update.pathType);
      },
    );
    return () => {
      disposed = true;
    };
  }, [href, isAlwaysOpenable, resolveOrigin, sourceKind]);

  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (!href) return;

    if (href.startsWith('http://') || href.startsWith('https://')) {
      void ipcService.file.openExternal(href).catch(() => {
        toastController.error({
          title: t`Failed to open link`,
          description: t`Unable to open this link`,
        });
      });
      return;
    }

    if (href.startsWith('#')) {
      const element = document.querySelector(href);
      element?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (href.startsWith('mailto:')) {
      ipcService.file.openExternal(href).catch(() => {
        toastController.error({
          title: t`Failed to open email`,
          description: t`Unable to open your email app`,
        });
      });
      return;
    }

    if (isAllowedExternalAppLink(href)) {
      ipcService.file.openExternal(href).catch(() => {
        toastController.error({
          title: t`Failed to open link`,
          description: `${t`Unable to open this link`} ${href}`,
        });
      });
      return;
    }

    if (href.startsWith('verdent-preview://')) {
      let filePath = decodeURIComponent(href.replace(/^verdent-preview:\/\//, ''));
      if (/^\/[a-zA-Z]:[/\\]/.test(filePath)) {
        filePath = filePath.slice(1);
      }
      const origin = resolveOrigin();
      if (origin.workspaceId) {
        try {
          await openFileIntent({
            workspaceId: origin.workspaceId,
            servicesKey: origin.servicesKey,
            projectId: origin.projectId,
            projectSource: origin.projectSource,
            filePath,
            workspacePath: origin.basePath,
            delegateSystemOpen: false,
            fileTreeVisible: origin.fileTreeVisible,
          });
          return;
        } catch {
          // fall through
        }
      }
      ipcService.file.openExternal(filePath).catch(() => {
        toastController.error({
          title: t`Failed to open link`,
          description: `${t`Unable to open this link`} ${filePath}`,
        });
      });
      return;
    }

    // Other protocols or relative links - treat as a workspace file path
    const origin = resolveOrigin();
    const filePath = await resolveFileHref(href, origin);

    if (await openPathInSystemIfNeeded(filePath, origin)) {
      return;
    }

    if (/\.html?$/i.test(filePath)) {
      openUrlInPreview({
        url: URI.file(filePath).toString(),
        projectRef: origin.projectId === undefined || origin.projectSource === undefined
          ? undefined
          : { source: origin.projectSource, projectId: origin.projectId },
      });
      return;
    }

    if (origin.workspaceId) {
      try {
        await openFileIntent({
          workspaceId: origin.workspaceId,
          servicesKey: origin.servicesKey,
          projectId: origin.projectId,
          projectSource: origin.projectSource,
          filePath,
          workspacePath: origin.basePath,
          delegateSystemOpen: false,
          fileTreeVisible: origin.fileTreeVisible,
        });
        return;
      } catch {
        // fall through to external open
      }
    }
    ipcService.file.openExternal(filePath).catch(() => {
      toastController.error({
        title: t`Failed to open link`,
        description: `${t`Unable to open this link`} ${filePath}`,
      });
    });
  };

  const displayHref = href;
  const opensInBrowser =
    href?.startsWith('http://') === true || href?.startsWith('https://') === true;

  if (!isOpenable) {
    return <>{children}</>;
  }

  if (knowledgeCitationKind) {
    const citationHref = href as string;
    const citationTitle = citationTitleText(children) || t`Source document`;
    const citationFileKind = classifyKnowledgeCitationFile(citationTitle, citationHref);
    const sourceLabel = knowledgeCitationSourceLabel(knowledgeCitationKind);
    return (
      <KnowledgeCitationPreviewCard
        href={citationHref}
        onClick={handleClick}
        linkKind={knowledgeCitationKind}
        fileKind={citationFileKind}
        title={citationTitle}
        sourceLabel={sourceLabel}
        context={knowledgeCitationContext}
        displayMode={knowledgeCitationDisplayMode}
      >
        <InsideMarkdownLinkContext.Provider value={true}>
          {children}
        </InsideMarkdownLinkContext.Provider>
      </KnowledgeCitationPreviewCard>
    );
  }

  return (
    <Tooltip content={<span className='block max-w-[300px] break-all'>{href}</span>} delay={300}>
      <a
        href={displayHref}
        onClick={handleClick}
        className={`cursor-pointer ${MARKDOWN_LINK_COLOR_CLASS_NAME} ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`}
      >
        {opensInBrowser ? <MarkdownBrowserLinkIcon /> : null}
        {openablePathType === 'file' ? <MarkdownFileLinkIcon path={href ?? ''} /> : null}
        <InsideMarkdownLinkContext.Provider value={true}>
          {children}
        </InsideMarkdownLinkContext.Provider>
      </a>
    </Tooltip>
  );
};

function getBareLinkText(children: React.ReactNode): string | undefined {
  if (typeof children === 'string') return children;
  if (Array.isArray(children) && children.length === 1 && typeof children[0] === 'string') {
    return children[0];
  }
  return undefined;
}

function decodeUriSafe(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

// GFM's autolink-literal extension can over-match trailing full-width
// punctuation into the URL when it directly follows the link with no space
// (e.g. "http://x.com（说明）"). Detect that case by checking whether the
// rendered label decodes to the same text as the href: that only happens
// for bare-URL autolinks, never for an explicit `[label](href)` link
// written by the author, so this trimming never touches a real label or a
// legitimate query string containing punctuation. The href itself (and its
// percent-encoded reserved characters like %2F / %3F) is never decoded or
// otherwise rewritten - only the already-plaintext label is used to find
// where the accidental punctuation starts, and the href is trimmed to the
// matching plain-ASCII prefix.
function MarkdownLink({
  children,
  href,
  title,
  knowledgeCitationDisplayMode,
}: {
  children: React.ReactNode;
  href?: string;
  title?: string;
  knowledgeCitationDisplayMode?: 'expanded' | 'compact';
}) {
  if (href && isVideoResource(href)) {
    return <MarkdownVideo src={href} fallback={children} />;
  }

  const linkText = getBareLinkText(children);
  const isBareUrlAutolink =
    href !== undefined && linkText !== undefined && decodeUriSafe(href) === linkText;

  if (isBareUrlAutolink && href && (href.startsWith('http://') || href.startsWith('https://'))) {
    const suffixIndex = linkText.search(/[（，。；：]/);
    if (suffixIndex > 0) {
      const cleanText = linkText.slice(0, suffixIndex);
      const suffix = linkText.slice(suffixIndex);
      // suffixIndex only matches once the plain URL portion has ended, so
      // cleanText is always a plain-ASCII prefix and encodeURI is a no-op on
      // it; this keeps the trimmed href identical to what the author typed.
      const cleanHref = encodeURI(cleanText);
      return (
        <>
          <MarkdownAnchor href={cleanHref} knowledgeCitationDisplayMode={knowledgeCitationDisplayMode}>
            {cleanText}
          </MarkdownAnchor>
          {suffix}
        </>
      );
    }
  }

  return (
    <MarkdownAnchor
      href={href}
      title={title}
      knowledgeCitationDisplayMode={knowledgeCitationDisplayMode}
    >
      {children}
    </MarkdownAnchor>
  );
}

export const markdownComponents: Partial<Components> = {
  pre: createPreComponent(),
  code: createCodeComponent(() => []),
  ...markdownTableComponents,
  a: ({ children, href, title }: any) => <MarkdownLink href={href} title={title}>{children}</MarkdownLink>,
  p: ({ children, className, node, ...props }) => {
    const Tag = hasBlockKnowledgeCitation(node) ? 'div' : 'p';
    const visibleChildren = suppressKnowledgeCitationCardSeparators(children);
    return (
      <Tag {...props} className={mergeMarkdownClassNames(MARKDOWN_PARAGRAPH_CLASS_NAME, className)}>
        {visibleChildren}
      </Tag>
    );
  },
  h1: ({ children }: any) => (
    <h1 className='mt-4 mb-3 text-[14px] font-semibold leading-[22px]'>{children}</h1>
  ),
  h2: ({ children }: any) => (
    <h2 className='mt-[14px] mb-[10px] text-[14px] font-semibold leading-[22px]'>{children}</h2>
  ),
  h3: ({ children }: any) => (
    <h3 className='mt-3 mb-2 text-[14px] font-semibold leading-[22px]'>{children}</h3>
  ),
  h4: ({ children }: any) => (
    <h4 className='mt-[10px] mb-2 text-[14px] font-semibold leading-[22px]'>{children}</h4>
  ),
  h5: ({ children }: any) => (
    <h5 className='mt-2 mb-2 text-[13px] font-semibold leading-[150%]'>{children}</h5>
  ),
  h6: ({ children }: any) => (
    <h6 className='mt-2 mb-2 text-[11px] font-semibold leading-[150%]'>{children}</h6>
  ),
  ul: ({ children, className, node: _node, ...props }: any) => (
    <ul
      {...props}
      className={mergeMarkdownClassNames(
        'mt-4 mb-4 list-disc pl-[21px] last:mb-0 [&>li+li]:mt-2',
        className,
      )}
    >
      {children}
    </ul>
  ),
  ol: ({ children, className, node: _node, ...props }: any) => (
    <ol
      {...props}
      className={mergeMarkdownClassNames(
        'mt-4 mb-4 list-decimal pl-[21px] last:mb-0 [&>li+li]:mt-2',
        className,
      )}
    >
      {children}
    </ol>
  ),
  li: ({ children, className, node: _node, ...props }: any) => (
    <li {...props} className={markdownListItemClassName(className)}>
      {children}
    </li>
  ),
  blockquote: ({ children }: any) => (
    <blockquote className='my-4 border-l-4 border-content3 pl-4'>{children}</blockquote>
  ),
  hr: () => <hr className='my-4 border-t border-clear-100' />,
  img: MarkdownImage,
};

function normalizeImageSrc(src: string, isCloud: boolean): string {
  if (/^https?:\/\//i.test(src) || /^data:/i.test(src)) {
    return src;
  }
  if (/^verdent-preview:\/\//i.test(src)) {
    // For cloud projects the local protocol won't resolve — convert back to
    // an HTTP preview URL served by the container proxy.

    return src;
  }
  // Windows absolute path: C:\... or C:/...
  if (/^[a-zA-Z]:[/\\]/.test(src)) {
    const unixPath = src.replace(/\\/g, '/');

    // buildFilePreviewUrl gates on web mode internally; falls back to local protocol
    return `verdent-preview:///${unixPath}`;
  }
  // Unix absolute path: /Users/...
  if (src.startsWith('/')) {

    return `verdent-preview://${src}`;
  }
  return src;
}

function MarkdownVideo({ src, fallback }: { src: string; fallback: React.ReactNode }) {
  const isCloud = false;
  const normalizedSrc = useMarkdownVideoSource(src, isCloud);

  return (
    <span className='group relative my-4 block w-[568px] max-w-full'>
      <SafeVideo
        src={normalizedSrc}
        controls
        playsInline
        preload='metadata'
        fallback={<MarkdownAnchor href={src}>{fallback}</MarkdownAnchor>}
        className='block max-h-[70vh] w-full rounded-lg bg-black object-contain'
        aria-label={typeof fallback === 'string' ? fallback : undefined}
        downloadFileName={getVideoFileName(src)}
        downloadLabel={t`Download`}
      />
    </span>
  );
}

function getVideoFileName(src: string): string {
  const pathname = src.split(/[?#]/, 1)[0] ?? '';
  const fileName = pathname.split(/[/\\]/).pop();
  if (!fileName) return 'video.mp4';
  try {
    return decodeURIComponent(fileName);
  } catch {
    return fileName;
  }
}

function useMarkdownVideoSource(src: string, isCloud: boolean): string | undefined {
  const normalizedSrc = normalizeImageSrc(src, isCloud);
  const localPath = getLocalFilePath(src);
  const [localSource, setLocalSource] = useState<{
    path: string;
    url?: string;
    failed?: boolean;
  }>();

  useEffect(() => {
    if (!localPath) {
      setLocalSource(undefined);
      return;
    }

    let disposed = false;
    let objectUrl: string | undefined;

    void ipcService.file
      .readFileBuffer(0, localPath)
      .then(buffer => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(buffer)], { type: getVideoMimeType(localPath) }),
        );
        setLocalSource({ path: localPath, url: objectUrl });
      })
      .catch(() => {
        if (!disposed) {
          setLocalSource({ path: localPath, failed: true });
        }
      });

    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [localPath]);

  if (!localPath) return normalizedSrc;
  if (localSource?.path !== localPath) return undefined;
  return localSource.failed ? normalizedSrc : localSource.url;
}

function getVideoMimeType(filePath: string): string {
  const extension = filePath.split(/[?#]/, 1)[0]?.split('.').pop()?.toLowerCase();
  if (extension === 'webm') return 'video/webm';
  if (extension === 'mov') return 'video/quicktime';
  if (extension === 'ogg' || extension === 'ogv') return 'video/ogg';
  return 'video/mp4';
}

function decodeMarkdownImagePath(src: string): string {
  try {
    return decodeURIComponent(src);
  } catch {
    return src;
  }
}

/**
 * Extract a local file path from a markdown image `src`.
 * Returns the decoded absolute file path, or null if `src` is a remote URL / data URI.
 */
function extractLocalFilePath(src: string): string | null {
  let raw = src;
  // Handle verdent-preview:// URLs — strip the scheme to recover the file path.
  if (/^verdent-preview:\/\//i.test(raw)) {
    raw = raw.replace(/^verdent-preview:\/\//i, '');
  }
  if (/^https?:\/\//i.test(raw) || /^data:/i.test(raw)) {
    return null;
  }
  // Unix absolute or Windows absolute
  if (!raw.startsWith('/') && !/^[a-zA-Z]:[/\\]/.test(raw)) {
    return null;
  }
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // keep as-is
  }
  // Windows paths extracted from verdent-preview:///C:/... have a leading slash
  if (/^\/[a-zA-Z]:[/\\]/.test(raw)) {
    raw = raw.slice(1);
  }
  return raw;
}

export function MarkdownImage({ src, alt }: { src?: string; alt?: string }) {
  useLingui();

  const { resolveOrigin } = useFileLinkOriginResolver();
  const isCloud = false;
  const normalizedSrc = src ? normalizeImageSrc(src, isCloud) : src;
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [dimensions, setDimensions] = useState<MarkdownImageDimensions | null>(() => {
    if (!normalizedSrc) return null;
    return markdownImageDimensionsCache.get(normalizedSrc) ?? null;
  });
  const [isLoaded, setIsLoaded] = useState(() =>
    Boolean(normalizedSrc && markdownImageDimensionsCache.has(normalizedSrc)),
  );

  const localFilePath = useMemo(() => (src ? extractLocalFilePath(src) : null), [src]);

  const handleEdit = useCallback(() => {
    if (!localFilePath) return;
    const origin = resolveOrigin();
    void openFileIntent({
      workspaceId: origin.workspaceId,
      servicesKey: origin.servicesKey,
      projectId: origin.projectId,
      projectSource: origin.projectSource,
      filePath: localFilePath,
      workspacePath: origin.basePath,
      delegateSystemOpen: false,
      fileTreeVisible: origin.fileTreeVisible,
    });
  }, [localFilePath, resolveOrigin]);

  useEffect(() => {
    if (!normalizedSrc) {
      setDimensions(null);
      setIsLoaded(false);
      return;
    }

    const cached = markdownImageDimensionsCache.get(normalizedSrc);
    if (cached) {
      setDimensions(cached);
      setIsLoaded(true);
      return;
    }

    setDimensions(null);
    setIsLoaded(false);
  }, [normalizedSrc]);

  const handleClick = useCallback(() => {
    if (normalizedSrc) setIsPreviewOpen(true);
  }, [normalizedSrc]);

  if (!normalizedSrc) return null;

  if (hasError) {
    return (
      <a
        href={normalizedSrc}
        target='_blank'
        rel='noreferrer'
        className={`text-[13px] break-words ${MARKDOWN_LINK_COLOR_CLASS_NAME} ${MARKDOWN_LINK_SPACING_CLASS_NAME} ${MARKDOWN_LINK_FONT_WEIGHT_CLASS_NAME} ${MARKDOWN_LINK_UNDERLINE_CLASS_NAME}`}
      >
        {alt || normalizedSrc}
      </a>
    );
  }

  const imageData = [
    {
      id: normalizedSrc,
      name: alt || 'image',
      objectUrl: normalizedSrc,
      source: /^https?:\/\//i.test(src ?? normalizedSrc)
        ? { url: normalizedSrc }
        : { path: src ?? normalizedSrc },
    },
  ];
  const fallbackAspectRatio = '16 / 9';
  const imageAspectRatio = dimensions
    ? `${dimensions.width} / ${dimensions.height}`
    : fallbackAspectRatio;
  const imageWidth = dimensions
    ? Math.min(dimensions.width, dimensions.width / dimensions.height * 400)
    : undefined;

  const overlayBtnClass =
    'text-white bg-black/15 ring-1 ring-white/15 backdrop-blur-[2px] rounded-[4px] data-[hover=true]:bg-black/25 data-[hover=true]:ring-white/25';

  return (
    <>
      <span
        className='group relative my-2 block max-w-full max-h-[400px] rounded-[6px] overflow-hidden bg-black-clear-4-v2'
        style={{ aspectRatio: imageAspectRatio, width: imageWidth }}
      >
        <img
          src={normalizedSrc}
          alt={alt || ''}
          width={dimensions?.width}
          height={dimensions?.height}
          className={`block w-full h-auto max-w-full max-h-[400px] rounded-[6px] cursor-pointer hover:opacity-90 transition-opacity object-contain ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={handleClick}
          onError={() => {
            setHasError(true);
          }}
          onLoad={event => {
            const target = event.currentTarget;
            const naturalWidth = target.naturalWidth;
            const naturalHeight = target.naturalHeight;
            if (naturalWidth > 0 && naturalHeight > 0) {
              const nextDimensions = { width: naturalWidth, height: naturalHeight };
              markdownImageDimensionsCache.set(normalizedSrc, nextDimensions);
              setDimensions(nextDimensions);
            }
            setIsLoaded(true);
          }}
        />
        {localFilePath && isLoaded && (
          <div className='absolute bottom-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity'>
            <IconButton
              size={20}
              tooltip={t`Edit`}
              icon={<EditPlanWindowIcon size={12} />}
              className={overlayBtnClass}
              onPress={handleEdit}
            />
          </div>
        )}
      </span>
      <ImagePreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        images={imageData}
        initialImageId={normalizedSrc}
      />
    </>
  );
}
