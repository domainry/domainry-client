import { PRESENTATION_EXTENSIONS } from '../utils/presentation.js';
import { parseApplyPatchInput } from './applyPatch.js';

export const ARTIFACT_FILE_EXTS = [
  'html',
  'htm',
  'md',
  'pdf',
  'docx',
  'doc',
  ...PRESENTATION_EXTENSIONS,
  'xlsx',
  'xls',
  'xlsm',
  'csv',
  'json',
  'yaml',
  'yml',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'svg',
  'webp',
  'bmp',
  'ico',
  'zip',
] as const;

export const ARTIFACT_FILE_EXT_SET = new Set<string>(ARTIFACT_FILE_EXTS);

const ARTIFACT_EXT_PATTERN = [...ARTIFACT_FILE_EXTS]
  .sort((a, b) => b.length - a.length)
  .join('|');

const BASH_WRITE_FILE_REGEX =
  /(?:^|\s|;|&&|\|)(?:cat\s*(?:>>?)|tee(?:\s+-a)?|>\s*)\s*([^\s<>|&;'"]+)/gm;

const OUTPUT_FLAG_REGEX =
  /(?:^|\s)(?:-o|-O|--output|--outfile|--out|--out-file|--out-dir|--output-file)(?:\s+|=)(["']?)([^\s"'|&;<>]+)\1/g;

const COPY_MOVE_REGEX = /(?:^|\s|;|&&|\|)\s*(?:cp|mv|rsync|install)\b([^;&|\n]*)/g;

const PRODUCER_COMMAND_REGEX =
  /(?:^|\s|;|&&|\|)\s*(?:python3?|node|deno|bun|ruby|perl|php|java|pandoc|soffice|libreoffice|wkhtmltopdf|weasyprint|ffmpeg|magick|convert|jupyter|nbconvert|npm|pnpm|yarn|make|cargo|go|dotnet)\b/;

const MKDIR_REGEX = /(?:^|\s|;|&&|\|)\s*mkdir\b([^;&|\n]*)/g;

const PRODUCIBLE_TOKEN_REGEX = new RegExp(
  `(?:[a-zA-Z]:[\\\\/]|[/\\\\]{2}[^\\s'"\`]+|/|~/|\\\\.{1,2}[\\\\/])?[^\\s'"\`|&;<>]+\\.(?:${ARTIFACT_EXT_PATTERN})\\b`,
  'giu',
);

const MARKDOWN_LINK_DESTINATION_RE = /!?\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\n)]*?))\s*\)/g;

const BACKTICK = '`';
const PATH_BOUNDARY_PREFIX = `(?:^|[\\s${BACKTICK}"'（(：:、，,])`;
const PATH_BOUNDARY_SUFFIX = `(?=$|[\\s${BACKTICK}"'）).,，、:：;；!?！？]|。)`;

const VISIBLE_TEXT_FILE_REGEX = new RegExp(
  `${PATH_BOUNDARY_PREFIX}((?:/[^\\s${BACKTICK}"'）),，、:：;；!?！？<>|]+)+\\.(?:${ARTIFACT_EXT_PATTERN}))${PATH_BOUNDARY_SUFFIX}`,
  'giu',
);

const VISIBLE_TEXT_FOLDER_REGEX = new RegExp(
  `${PATH_BOUNDARY_PREFIX}((?:/[^\\s${BACKTICK}"'）),，、:：;；!?！？<>|]+)+/*)${PATH_BOUNDARY_SUFFIX}`,
  'giu',
);

const URI_SCHEME_SUFFIX_REGEX = /(?:^|[^a-z0-9+.-])([a-z][a-z0-9+.-]*):$/i;

export interface ArtifactPathReference {
  path: string;
  isDirectory?: boolean;
}

const ARTIFACT_FILE_TOOL_NAMES = new Set([
  'apply_patch',
  'create_file',
  'file_edit',
  'file_edit_parallel',
  'file_write',
  'multiedit',
  'str_replace_based_edit_tool',
]);

type ArtifactToolCallLike = {
  type?: string;
  toolName?: string;
  toolStatus?: string;
  toolInput?: unknown;
  childTree?: { messages?: readonly unknown[] } | null;
};

export function getArtifactFileExt(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() ?? '';
  if (!name.includes('.')) return '';
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function isArtifactFileExt(filePath: string): boolean {
  return ARTIFACT_FILE_EXT_SET.has(getArtifactFileExt(filePath));
}

export function isAbsoluteArtifactPath(filePath: string): boolean {
  return (
    filePath.startsWith('/') ||
    filePath.startsWith('~/') ||
    /^[a-zA-Z]:[/\\]/.test(filePath) ||
    /^[/\\]{2}[^/\\]/.test(filePath)
  );
}

/** Collects absolute artifact paths from successful structured file-tool calls. */
export function collectSuccessfulArtifactFilePaths(
  messages: readonly unknown[],
  workspacePath?: string,
): string[] {
  const paths = new Set<string>();

  const visit = (items: readonly unknown[]): void => {
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const toolCall = item as ArtifactToolCallLike;
      if (toolCall.type !== 'toolCall') continue;

      if (
        toolCall.toolStatus === 'success' &&
        toolCall.toolName &&
        ARTIFACT_FILE_TOOL_NAMES.has(toolCall.toolName) &&
        toolCall.toolInput &&
        typeof toolCall.toolInput === 'object'
      ) {
        const input = toolCall.toolInput as Record<string, unknown>;
        const candidates =
          toolCall.toolName === 'apply_patch'
            ? parseApplyPatchPaths(input)
            : [input.path, input.file_path, input.target_file];
        for (const path of candidates) {
          if (typeof path !== 'string') continue;
          const normalizedPath = resolveArtifactToolPath(path, workspacePath);
          if (!normalizedPath) continue;
          if (isAbsoluteArtifactPath(normalizedPath) && isArtifactFileExt(normalizedPath)) {
            paths.add(normalizedPath);
          }
        }
      }

      if (toolCall.childTree?.messages) visit(toolCall.childTree.messages);
    }
  };

  visit(messages);
  return [...paths];
}

function resolveArtifactToolPath(path: string, workspacePath?: string): string | null {
  const normalizedPath = path.trim().replaceAll('\\', '/');
  if (!normalizedPath) return null;
  if (isAbsoluteArtifactPath(normalizedPath)) return normalizedPath;

  const normalizedWorkspace = workspacePath?.trim().replaceAll('\\', '/').replace(/\/+$/, '');
  if (!normalizedWorkspace || !isAbsoluteArtifactPath(normalizedWorkspace)) return null;
  const relativeSegments = normalizedPath.replace(/^\.\//, '').split('/');
  if (relativeSegments.some(segment => segment === '..')) return null;
  return `${normalizedWorkspace}/${relativeSegments.filter(Boolean).join('/')}`;
}

function parseApplyPatchPaths(input: Record<string, unknown>): string[] {
  if (typeof input.input === 'string') {
    return parseApplyPatchInput(input.input)
      .filter(operation => operation.type !== 'delete_file')
      .map(operation => operation.path);
  }
  return input.type !== 'delete_file' && typeof input.path === 'string' ? [input.path] : [];
}

function decodePathText(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

export function normalizeMarkdownArtifactDestination(rawDestination: string): string | null {
  const destination = rawDestination.trim();
  if (!destination) return null;

  if (destination.startsWith('file://')) {
    try {
      const url = new URL(destination);
      const pathname = decodePathText(url.pathname);
      const path = /^[a-zA-Z]:\//.test(pathname.slice(1)) ? pathname.slice(1) : pathname;
      if (url.host) return `//${url.host}${path}`;
      return path;
    } catch {
      return null;
    }
  }

  const decoded = decodePathText(destination);
  return isAbsoluteArtifactPath(decoded) ? decoded : null;
}

function pushPath(out: string[], raw: string | undefined): void {
  const p = raw?.trim();
  if (!p) return;
  if (p.startsWith('-')) return;
  if (p === '.' || p === '..' || p === '/') return;
  out.push(p);
}

function isUriSchemePrefixedPath(text: string, match: RegExpExecArray, path: string): boolean {
  const pathIndex = match.index + match[0].length - path.length;
  const scheme = URI_SCHEME_SUFFIX_REGEX.exec(text.slice(0, pathIndex))?.[1];
  return Boolean(scheme && (path.startsWith('//') || scheme.toLowerCase() === 'file'));
}

export function extractArtifactPathsFromBashCommand(command: string): ArtifactPathReference[] {
  const paths: string[] = [];
  const dirs: string[] = [];

  BASH_WRITE_FILE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BASH_WRITE_FILE_REGEX.exec(command)) !== null) {
    pushPath(paths, match[1]);
  }

  OUTPUT_FLAG_REGEX.lastIndex = 0;
  while ((match = OUTPUT_FLAG_REGEX.exec(command)) !== null) {
    pushPath(paths, match[2]);
  }

  COPY_MOVE_REGEX.lastIndex = 0;
  while ((match = COPY_MOVE_REGEX.exec(command)) !== null) {
    const tail = (match[1] ?? '').trim();
    if (!tail) continue;
    const tokens = tail.split(/\s+/).filter(tok => tok && !tok.startsWith('-'));
    if (tokens.length >= 2) {
      pushPath(paths, tokens[tokens.length - 1].replace(/^["']|["']$/g, ''));
    }
  }

  if (PRODUCER_COMMAND_REGEX.test(command)) {
    PRODUCIBLE_TOKEN_REGEX.lastIndex = 0;
    while ((match = PRODUCIBLE_TOKEN_REGEX.exec(command)) !== null) {
      pushPath(paths, match[0]);
    }
  }

  MKDIR_REGEX.lastIndex = 0;
  while ((match = MKDIR_REGEX.exec(command)) !== null) {
    const tail = (match[1] ?? '').trim();
    if (!tail) continue;
    const tokens = tail.split(/\s+/).filter(tok => tok && !tok.startsWith('-'));
    for (const tok of tokens) {
      pushPath(dirs, tok.replace(/^["']|["']$/g, '').replace(/\/+$/, ''));
    }
  }

  const seen = new Set<string>();
  const out: ArtifactPathReference[] = [];
  for (const p of paths) {
    if (seen.has(p)) continue;
    seen.add(p);
    out.push({ path: p });
  }
  for (const p of dirs) {
    if (seen.has(p)) continue;
    seen.add(p);
    out.push({ path: p, isDirectory: true });
  }
  return out;
}

export function parseArtifactFileReferencesFromVisibleText(text: string): ArtifactPathReference[] {
  const out: ArtifactPathReference[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  MARKDOWN_LINK_DESTINATION_RE.lastIndex = 0;
  while ((match = MARKDOWN_LINK_DESTINATION_RE.exec(text)) !== null) {
    const path = normalizeMarkdownArtifactDestination(match[1] ?? match[2] ?? '');
    if (!path || seen.has(path) || !isArtifactFileExt(path)) continue;
    seen.add(path);
    out.push({ path });
  }

  VISIBLE_TEXT_FILE_REGEX.lastIndex = 0;
  while ((match = VISIBLE_TEXT_FILE_REGEX.exec(text)) !== null) {
    const path = match[1];
    if (!path || seen.has(path) || !isArtifactFileExt(path)) continue;
    if (isUriSchemePrefixedPath(text, match, path)) continue;
    seen.add(path);
    out.push({ path });
  }

  return out;
}

export function parseArtifactFolderReferencesFromVisibleText(text: string): ArtifactPathReference[] {
  const out: ArtifactPathReference[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  VISIBLE_TEXT_FOLDER_REGEX.lastIndex = 0;
  while ((match = VISIBLE_TEXT_FOLDER_REGEX.exec(text)) !== null) {
    const path = match[1];
    if (!path || seen.has(path) || getArtifactFileExt(path)) continue;
    if (isUriSchemePrefixedPath(text, match, path)) continue;
    seen.add(path);
    out.push({ path, isDirectory: true });
  }

  return out;
}
