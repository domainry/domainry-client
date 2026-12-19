import type { ProjectSourceKind } from '@/models/projectSource';
import {
  getArtifactFileExt,
  isAbsoluteArtifactPath,
  parseArtifactFileReferencesFromVisibleText,
  parseArtifactFolderReferencesFromVisibleText,
} from '@verdent/shared/functions';
import { PRESENTATION_EXTENSIONS } from '@verdent/shared/utils';
import { parseTaskSummary } from '../TaskGroupCard/parseTaskSummary';

export type CreationCategory = 'Websites' | 'Documents' | 'Data' | 'Images' | 'Files';

export type UrlCreationRoute = { path: string; label: string };
export type UrlCreationPreviewToolName = 'open_in_browser' | 'web_open_in_browser';

export type CreationItem =
  | {
      type?: 'file';
      path: string;
      category: CreationCategory;
      isDirectory?: boolean;
    }
  | {
      type: 'url';
      url: string;
      title?: string;
      routes?: UrlCreationRoute[];
      previewToolName?: UrlCreationPreviewToolName;
      projectSource?: ProjectSourceKind;
      category: 'Websites';
    };

export type FileCreationItem = Extract<CreationItem, { path: string }>;
export type UrlCreationItem = Extract<CreationItem, { type: 'url' }>;

const FEED_LOCAL_PREVIEW_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '0.0.0.0']);
const FEED_HTTP_PREVIEW_HOST_SUFFIXES = [
  '.preview.verdent.ai',
  '.dev-preview.verdent.ai',
  '.fenji-preview.verdent.ai',
  '.verdent.app',
] as const;

export function isAllowedFeedBrowserPreviewUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') return true;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return (
      FEED_LOCAL_PREVIEW_HOSTS.has(hostname) ||
      hostname.endsWith('.localhost') ||
      FEED_HTTP_PREVIEW_HOST_SUFFIXES.some(suffix => hostname.endsWith(suffix))
    );
  } catch {
    return false;
  }
}

export function isUrlCreationItem(item: CreationItem): item is UrlCreationItem {
  return item.type === 'url';
}

export function isFileCreationItem(item: CreationItem): item is FileCreationItem {
  return item.type !== 'url';
}

const EXT_CATEGORY: Record<string, CreationCategory> = {
  html: 'Websites',
  htm: 'Websites',
  md: 'Documents',
  pdf: 'Documents',
  docx: 'Documents',
  doc: 'Documents',
  ...Object.fromEntries(
    PRESENTATION_EXTENSIONS.map(extension => [extension, 'Documents' as const]),
  ),
  xlsx: 'Data',
  xls: 'Data',
  xlsm: 'Data',
  csv: 'Data',
  zip: 'Files',
  png: 'Images',
  jpg: 'Images',
  jpeg: 'Images',
  gif: 'Images',
};

const FEED_EXT_CATEGORY: Record<string, CreationCategory> = {
  html: 'Websites',
  htm: 'Websites',
};

export const CREATION_CATEGORIES: CreationCategory[] = [
  'Websites',
  'Documents',
  'Data',
  'Images',
  'Files',
];

export function getCreationCategory(filePath: string): CreationCategory | null {
  const ext = getArtifactFileExt(filePath);
  return ext ? (EXT_CATEGORY[ext] ?? null) : null;
}

function getFeedCreationCategory(filePath: string): CreationCategory | null {
  const ext = getArtifactFileExt(filePath);
  return ext ? (FEED_EXT_CATEGORY[ext] ?? null) : null;
}

function pushCreationItem(
  items: FileCreationItem[],
  seen: Set<string>,
  filePath: string | null,
  getCategory: (filePath: string) => CreationCategory | null,
): void {
  if (!filePath || seen.has(filePath)) return;
  const category = getCategory(filePath);
  if (!category) return;
  seen.add(filePath);
  items.push({ path: filePath, category });
}

export function parseCreationPathsFromVisibleText(text: string): FileCreationItem[] {
  return parseCreationPathsFromVisibleTextWithCategory(text, getCreationCategory);
}

export function parseFeedCreationPathsFromVisibleText(text: string): FileCreationItem[] {
  return parseCreationPathsFromVisibleTextWithCategory(text, getFeedCreationCategory);
}

function parseCreationPathsFromVisibleTextWithCategory(
  text: string,
  getCategory: (filePath: string) => CreationCategory | null,
): FileCreationItem[] {
  const items: FileCreationItem[] = [];
  const seen = new Set<string>();
  for (const { path } of parseArtifactFileReferencesFromVisibleText(text)) {
    pushCreationItem(items, seen, path, getCategory);
  }
  return items;
}

export function parseFolderPathsFromVisibleText(text: string): FileCreationItem[] {
  const items: FileCreationItem[] = [];
  const seen = new Set<string>();
  for (const { path } of parseArtifactFolderReferencesFromVisibleText(text)) {
    if (seen.has(path)) continue;
    seen.add(path);
    items.push({ path, category: 'Files', isDirectory: true });
  }
  return items;
}

function normalizePath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const path = raw.trim();
  if (!path || !isAbsoluteArtifactPath(path)) return null;
  return path;
}

export function parseCreationPaths(text: string): FileCreationItem[] {
  const summary = parseTaskSummary(text);
  const artifacts = summary?.artifacts;
  if (!artifacts) return [];

  const items: FileCreationItem[] = [];
  const seen = new Set<string>();

  for (const category of CREATION_CATEGORIES) {
    const paths = artifacts[category];
    if (!Array.isArray(paths)) continue;
    for (const rawPath of paths) {
      const path = normalizePath(rawPath);
      if (!path || seen.has(path)) continue;
      const extCategory = getCreationCategory(path);
      if (extCategory) {
        seen.add(path);
        items.push({ path, category: extCategory });
        continue;
      }
      if (category !== 'Files' || getArtifactFileExt(path)) continue;
      seen.add(path);
      items.push({ path, category, isDirectory: true });
    }
  }

  return items;
}
