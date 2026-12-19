import type { UserMessageBody } from '@verdent/shared';
import type { FileCreationItem } from './parseCreationPaths';

const HIDDEN_SUPPORT_MARKDOWN_FILES = new Set([
  'agents.md',
  'changelog.md',
  'claude.md',
  'code_of_conduct.md',
  'contributing.md',
  'license.md',
  'readme.md',
  'security.md',
]);

const HIDDEN_SUPPORT_DIRECTORIES = new Set(['.agents', '.codex', '.github', '.verdent']);

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').toLowerCase();
}

function getFileName(filePath: string): string {
  return normalizePath(filePath).split('/').filter(Boolean).pop() ?? '';
}

function isSupportMarkdownFile(filePath: string): boolean {
  const normalizedPath = normalizePath(filePath);
  const segments = normalizedPath.split('/').filter(Boolean);
  return (
    HIDDEN_SUPPORT_MARKDOWN_FILES.has(getFileName(normalizedPath)) ||
    segments.some(segment => HIDDEN_SUPPORT_DIRECTORIES.has(segment))
  );
}

interface UserRequestReferences {
  text: string[];
  paths: string[];
}

function getUserRequestReferences(
  message: UserMessageBody | null | undefined,
): UserRequestReferences {
  const references: UserRequestReferences = { text: [], paths: [] };
  if (!message) return references;

  for (const block of message.content ?? []) {
    for (const content of block.content ?? []) {
      if (content.type === 'text') {
        references.text.push(normalizePath(content.text));
        continue;
      }
      if (content.type === 'command') {
        references.text.push(normalizePath(content.command));
        if (content.content) references.text.push(normalizePath(content.content));
        continue;
      }
      if (
        content.type === 'mention' &&
        (content.subtype === 'fs' ||
          content.subtype === 'conflict' ||
          content.subtype === 'plan' ||
          content.subtype === undefined) &&
        'path' in content &&
        content.path
      ) {
        references.paths.push(normalizePath(content.path));
      }
    }
  }
  return references;
}

function isPathTokenCharacter(value: string | undefined): boolean {
  return value !== undefined && /[a-z0-9_.\\/-]/i.test(value);
}

function containsBoundedToken(reference: string, token: string): boolean {
  let startIndex = reference.indexOf(token);
  while (startIndex !== -1) {
    const before = startIndex > 0 ? reference[startIndex - 1] : undefined;
    const after = reference[startIndex + token.length];
    if (!isPathTokenCharacter(before) && !isPathTokenCharacter(after)) return true;
    startIndex = reference.indexOf(token, startIndex + 1);
  }
  return false;
}

function matchesStructuredPath(referencePath: string, artifactPath: string): boolean {
  return (
    referencePath === artifactPath ||
    referencePath.endsWith(`/${artifactPath}`) ||
    artifactPath.endsWith(`/${referencePath}`)
  );
}

function isExplicitlyRequested(
  filePath: string,
  message: UserMessageBody | null | undefined,
): boolean {
  const normalizedPath = normalizePath(filePath);
  const fileName = getFileName(normalizedPath);
  const references = getUserRequestReferences(message);
  if (references.paths.some(reference => matchesStructuredPath(reference, normalizedPath))) {
    return true;
  }
  return references.text.some(reference => {
    if (containsBoundedToken(reference, normalizedPath)) return true;
    if (normalizedPath !== fileName && containsBoundedToken(reference, fileName)) return true;
    return fileName === 'readme.md' && containsBoundedToken(reference, 'readme');
  });
}

export function shouldShowMarkdownDiffArtifact(
  filePath: string,
  userMessage: UserMessageBody | null | undefined,
): boolean {
  if (!isSupportMarkdownFile(filePath)) return true;
  return isExplicitlyRequested(filePath, userMessage);
}

/**
 * A workspace-level git diff carries no session attribution: concurrent
 * sessions sharing one workspace see each other's commits inside their own
 * turn range. Intersecting the diff with the paths this turn actually wrote
 * restores attribution.
 *
 * Callers that cannot provide turn attribution may omit touchedPaths to keep
 * the legacy behaviour. An explicitly empty list means the turn wrote no
 * attributable files, so workspace-level Markdown must not be shown.
 */
function isTouchedByCurrentTurn(diffPath: string, normalizedTouchedPaths: string[]): boolean {
  const normalizedDiffPath = normalizePath(diffPath);
  return normalizedTouchedPaths.some(touched =>
    matchesStructuredPath(touched, normalizedDiffPath),
  );
}

export function buildVisibleMarkdownDiffArtifacts(
  files: readonly { path: string; status?: string }[],
  userMessage: UserMessageBody | null | undefined,
  touchedPaths?: readonly string[],
): FileCreationItem[] {
  const normalizedTouchedPaths = touchedPaths
    ? touchedPaths
        .filter(path => Boolean(path))
        .map(normalizePath)
    : null;

  return files
    .filter(file => /\.md$/i.test(file.path))
    .filter(file => file.status !== 'D')
    .filter(file => shouldShowMarkdownDiffArtifact(file.path, userMessage))
    .filter(
      file =>
        normalizedTouchedPaths === null ||
        isTouchedByCurrentTurn(file.path, normalizedTouchedPaths),
    )
    .map(file => ({ path: file.path, category: 'Documents' }));
}
