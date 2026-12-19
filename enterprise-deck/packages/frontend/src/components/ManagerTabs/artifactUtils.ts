import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { PRESENTATION_EXTENSIONS } from '@verdent/shared/utils';
import {
  parseCreationPathsFromVisibleText,
  parseFolderPathsFromVisibleText,
} from '@/components/ChatMessage/components/cards/MyCreationsCard/parseCreationPaths';
import { appController } from '@/models/AppController';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { FILE_WRITE_TOOL_NAMES } from '@/utils/agentWorkingTree/touchedFilePaths';

export interface ArtifactItem {
  filePath: string;
  projectName: string;
  taskName: string;
  taskSessionId: string;
  modifiedAt: number;
  messageId: string;
  isDirectory?: boolean;
}

export type ArtifactPathReference = Pick<ArtifactItem, 'filePath' | 'taskSessionId'>;

export const ARTIFACT_TYPE_EXTS = {
  websites: ['html', 'htm'],
  documents: ['md', 'markdown', 'pdf', 'docx', 'doc', ...PRESENTATION_EXTENSIONS, 'txt'],
  data: ['xlsx', 'xls', 'xlsm', 'csv', 'json', 'yaml', 'yml'],
  images: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'],
  files: ['zip', 'tar', 'gz', 'tgz', 'mp3', 'mp4', 'wav', 'mov'],
} as const;

export const ARTIFACT_EXTS = [...Object.values(ARTIFACT_TYPE_EXTS).flat()].sort(
  (a, b) => b.length - a.length,
);
export const ARTIFACT_EXT_SET = new Set<string>(ARTIFACT_EXTS);
const ARTIFACT_EXT_PATTERN = ARTIFACT_EXTS.join('|');

export function getArtifactFileExt(filePath: string): string {
  const name = getArtifactFileName(filePath);
  if (!name.includes('.')) return '';
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function getArtifactFileName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.split('/').filter(Boolean).pop() ?? filePath;
}

function encodeFileUrlPath(pathname: string): string {
  return pathname
    .split('/')
    .map((segment, index) => (index === 0 && segment === '' ? '' : encodeURIComponent(segment)))
    .join('/');
}

export function createArtifactFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  if (normalized.startsWith('//')) {
    const withoutPrefix = normalized.slice(2);
    const slashIndex = withoutPrefix.indexOf('/');
    if (slashIndex === -1) return `file://${encodeURIComponent(withoutPrefix)}`;
    const host = withoutPrefix.slice(0, slashIndex);
    const pathname = withoutPrefix.slice(slashIndex);
    return `file://${encodeURIComponent(host)}${encodeFileUrlPath(pathname)}`;
  }
  if (/^[a-zA-Z]:\//.test(normalized)) {
    return `file:///${normalized.slice(0, 2)}/${encodeFileUrlPath(normalized.slice(3))}`;
  }
  if (normalized.startsWith('/')) return `file://${encodeFileUrlPath(normalized)}`;
  return `file:///${encodeFileUrlPath(normalized)}`;
}

export function isArtifactExt(filePath: string): boolean {
  return ARTIFACT_EXT_SET.has(getArtifactFileExt(filePath));
}

export function isAbsoluteArtifactPath(filePath: string): boolean {
  return (
    filePath.startsWith('/') ||
    filePath.startsWith('~/') ||
    /^[a-zA-Z]:[/\\]/.test(filePath) ||
    /^[/\\]{2}[^/\\]/.test(filePath)
  );
}

export function resolveRelativeArtifactPath(base: string, filePath: string): string {
  if (!base || isAbsoluteArtifactPath(filePath)) return filePath;
  const trimmedBase = base.replace(/[\\/]+$/, '');
  const trimmedPath = filePath.replace(/^\.([/\\])/, '').replace(/^[\\/]+/, '');
  return `${trimmedBase}/${trimmedPath}`;
}

const FILE_TOOL_NAMES = FILE_WRITE_TOOL_NAMES;

const BASH_WRITE_FILE_REGEX =
  /(?:^|\s|;|&&|\|)(?:cat\s*(?:>>?)|tee(?:\s+-a)?|>\s*)\s*([^\s<>|&;'"]+)/gm;

// `-o foo.docx` / `--output=foo.xlsx` / `--out foo.pdf` style flags used by
// pandoc, ffmpeg, soffice, libreoffice, weasyprint, wkhtmltopdf, etc.
const OUTPUT_FLAG_REGEX =
  /(?:^|\s)(?:-o|-O|--output|--outfile|--out|--out-file|--out-dir|--output-file)(?:\s+|=)(["']?)([^\s"'|&;<>]+)\1/g;

// `cp src dst` / `mv src dst` / `rsync ... dst` — last positional arg is the
// destination. We capture the final non-flag token.
const COPY_MOVE_REGEX = /(?:^|\s|;|&&|\|)\s*(?:cp|mv|rsync|install)\b([^;&|\n]*)/g;

// Tokens that look like file names with a known producible extension. Used as
// a last-resort scan over the whole command so that e.g.
// `python make_doc.py sample1.docx` still surfaces `sample1.docx`.
const PRODUCIBLE_EXT = new RegExp(
  `(?:[a-zA-Z]:[\\\\/]|[/\\\\]{2}[^\\s'"\`]+|/|~/|\\\\.{1,2}[\\\\/])?[\\w./~+\\-\\\\:]+\\.(?:${ARTIFACT_EXT_PATTERN})\\b`,
  'gi',
);

// Commands that suggest "this invocation produced a file" (interpreted/script
// runners). When the command starts with one of these, we scan the whole
// command line for filename-looking tokens with producible extensions.
const PRODUCER_COMMAND_REGEX =
  /(?:^|\s|;|&&|\|)\s*(?:python3?|node|deno|bun|ruby|perl|php|java|pandoc|soffice|libreoffice|wkhtmltopdf|weasyprint|ffmpeg|magick|convert|jupyter|nbconvert|npm|pnpm|yarn|make|cargo|go|dotnet)\b/;

function pushPath(out: string[], raw: string | undefined) {
  const p = raw?.trim();
  if (!p) return;
  if (p.startsWith('-')) return;
  // Avoid obvious non-paths
  if (p === '.' || p === '..' || p === '/') return;
  out.push(p);
}

function extractFilePathsFromBashCommand(command: string): string[] {
  const paths: string[] = [];

  // 1. Redirects: `> foo`, `>> foo`, `tee foo`, `cat > foo`
  BASH_WRITE_FILE_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BASH_WRITE_FILE_REGEX.exec(command)) !== null) {
    pushPath(paths, m[1]);
  }

  // 2. Output flags: `-o foo.docx`, `--output=foo.xlsx`
  OUTPUT_FLAG_REGEX.lastIndex = 0;
  while ((m = OUTPUT_FLAG_REGEX.exec(command)) !== null) {
    pushPath(paths, m[2]);
  }

  // 3. cp/mv/rsync/install destination = last positional token in that segment
  COPY_MOVE_REGEX.lastIndex = 0;
  while ((m = COPY_MOVE_REGEX.exec(command)) !== null) {
    const tail = (m[1] ?? '').trim();
    if (!tail) continue;
    const tokens = tail.split(/\s+/).filter(tok => tok && !tok.startsWith('-'));
    if (tokens.length >= 2) {
      // Strip surrounding quotes if any
      const dst = tokens[tokens.length - 1].replace(/^["']|["']$/g, '');
      pushPath(paths, dst);
    }
  }

  // 4. Last-resort: when command looks like a producer (python/pandoc/...),
  //    sweep the whole command for tokens with known producible extensions.
  if (PRODUCER_COMMAND_REGEX.test(command)) {
    PRODUCIBLE_EXT.lastIndex = 0;
    while ((m = PRODUCIBLE_EXT.exec(command)) !== null) {
      pushPath(paths, m[0]);
    }
  }

  // De-dup while preserving order
  return [...new Set(paths)];
}

function addArtifact(
  results: Map<string, ArtifactItem>,
  filePath: string,
  projectName: string,
  taskName: string,
  taskSessionId: string,
  modifiedAt: number,
  messageId: string,
  isDirectory = false,
) {
  const compositeKey = `${taskSessionId}::${filePath}::${isDirectory ? 'dir' : 'file'}`;
  if (results.has(compositeKey)) return;
  results.set(compositeKey, {
    filePath,
    projectName,
    taskName,
    taskSessionId,
    modifiedAt,
    messageId,
    isDirectory,
  });
}

function walkMessages(
  messages: readonly unknown[],
  results: Map<string, ArtifactItem>,
  projectName: string,
  taskName: string,
  taskSessionId: string,
  turnTimestamp: number,
) {
  for (const msg of messages) {
    if (typeof msg !== 'object' || msg === null) continue;
    const typedMsg = msg as { type?: string };

    if (typedMsg.type !== 'toolCall') continue;
    const toolCall = msg as AgentWorkingTreeToolCallMessage;
    if (FILE_TOOL_NAMES.has(toolCall.toolName)) {
      const input = toolCall.toolInput as Record<string, unknown> | null;
      const filePath =
        (input?.['path'] as string) ||
        (input?.['file_path'] as string) ||
        (input?.['target_file'] as string) ||
        '';
      if (filePath) {
        addArtifact(
          results,
          filePath,
          projectName,
          taskName,
          taskSessionId,
          turnTimestamp,
          toolCall.id,
        );
      }
    } else if (toolCall.toolName === 'bash') {
      const input = toolCall.toolInput as Record<string, unknown> | null;
      const command = (input?.['command'] as string) ?? '';
      for (const filePath of extractFilePathsFromBashCommand(command)) {
        addArtifact(
          results,
          filePath,
          projectName,
          taskName,
          taskSessionId,
          turnTimestamp,
          toolCall.id,
        );
      }
    }
    if (toolCall.childTree?.messages) {
      walkMessages(
        toolCall.childTree.messages,
        results,
        projectName,
        taskName,
        taskSessionId,
        turnTimestamp,
      );
    }
  }
}

type ArtifactTextMessage = {
  type?: string;
  textType?: string;
  text?: string;
  id?: string | number;
};

function collectArtifactsFromVisibleText(
  messages: readonly unknown[],
  results: Map<string, ArtifactItem>,
  projectName: string,
  taskName: string,
  taskSessionId: string,
  turnTimestamp: number,
) {
  for (const msg of messages) {
    if (typeof msg !== 'object' || msg === null) continue;
    const textMessage = msg as ArtifactTextMessage;
    if (textMessage.type !== 'view' || textMessage.textType !== 'text' || !textMessage.text)
      continue;
    const messageId = textMessage.id == null ? `text:${turnTimestamp}` : String(textMessage.id);
    for (const { path: filePath } of parseCreationPathsFromVisibleText(textMessage.text)) {
      addArtifact(
        results,
        filePath,
        projectName,
        taskName,
        taskSessionId,
        turnTimestamp,
        messageId,
      );
    }
    for (const { path: filePath } of parseFolderPathsFromVisibleText(textMessage.text)) {
      addArtifact(
        results,
        filePath,
        projectName,
        taskName,
        taskSessionId,
        turnTimestamp,
        messageId,
        true,
      );
    }
  }
}

function collectArtifactsFromSession(
  session: SessionModel,
  projectName: string,
  results: Map<string, ArtifactItem>,
  onlyManagerInitiated = false,
) {
  for (const turn of session.chatTurns) {
    if (onlyManagerInitiated && !turn.userMessage?.initiatedByManager) {
      continue;
    }
    const messages = turn.agentWorkingTree?.messages ?? [];
    const rawContent = turn.userMessage?.content;
    const taskName = rawContent
      ? (Array.isArray(rawContent)
          ? rawContent
              .flatMap((block: { content: { type: string; text?: string }[] }) =>
                block.content.filter(n => n.type === 'text').map(n => n.text ?? ''),
              )
              .join('')
          : String(rawContent)
        ).slice(0, 40)
      : '';
    const timestamp =
      typeof turn.userMessageTimestamp === 'number' ? turn.userMessageTimestamp : Date.now();
    walkMessages(messages, results, projectName, taskName, session.id, timestamp);
    collectArtifactsFromVisibleText(
      messages,
      results,
      projectName,
      taskName,
      session.id,
      timestamp,
    );
  }
}

export function collectSessionArtifacts(
  session: SessionModel,
  projectName: string,
  taskSessions?: { session: SessionModel; projectName: string }[],
): ArtifactItem[] {
  const results = new Map<string, ArtifactItem>();
  collectArtifactsFromSession(session, projectName, results);
  if (taskSessions) {
    // Collect *every* turn of the worker sessions, not just turns whose
    // user message was marked `initiatedByManager`. Worker sessions are
    // already filtered upstream to "sessions whose orchestratorSessionId
    // matches this manager session" — once a session belongs to the
    // manager-orchestrated work tree, all artifacts it produces (including
    // bash side-effects from chained tool calls and follow-up user turns)
    // should surface in My Creations. The previous `initiatedByManager`
    // filter dropped artifacts produced inside agent tool chains whose
    // turn message did not carry the flag.
    for (const { session: taskSession, projectName: taskProjectName } of taskSessions) {
      collectArtifactsFromSession(taskSession, taskProjectName, results, false);
    }
  }
  return [...results.values()].sort((a, b) => b.modifiedAt - a.modifiedAt);
}

/**
 * Find the project that owns the given session, including the Manager project.
 * `appController.projects` intentionally excludes the Manager project, so a
 * naive `appController.projects.find(...)` lookup will miss artifacts produced
 * directly in the Manager session (not dispatched to a sub-task). Callers that
 * need to resolve workspace paths / verify file accessibility for artifacts
 * must use this helper so Manager-produced files are surfaced too.
 */
export function findArtifactProject(sessionId: string | undefined): ProjectModel | undefined {
  if (!sessionId) return undefined;
  return getArtifactProjectCandidates().find(project => project.findSessionById(sessionId));
}

/**
 * Resolve the Manager session-specific display name for an artifact. The
 * Manager project is a single shared project whose `name` is always "Manager",
 * so attributing every Manager-produced file to "Manager" hides which Manager
 * session actually created it. When the session belongs to the Manager project,
 * return that session's own name (e.g. "Manager-new", "Manager-45") so My
 * Creations can show the concrete Manager instead of the generic project name.
 */
export function resolveManagerSessionName(sessionId: string | undefined): string | undefined {
  if (!sessionId) return undefined;
  const managerProject = appController.managerProject;
  if (!managerProject) return undefined;
  const session = managerProject.findSessionById(sessionId);
  return session?.name || undefined;
}

/**
 * Find a project whose project path or any workspace path is a prefix of the
 * given absolute file path. Used as a fallback when the artifact's task session
 * cannot resolve a project (e.g. files written into the shared base workspace).
 */
export function findProjectByFilePath(filePath: string | undefined): ProjectModel | undefined {
  if (!filePath) return undefined;
  const normalized = filePath.replace(/\\/g, '/');
  const candidates = getArtifactProjectCandidates();

  let bestMatch: ProjectModel | undefined;
  let bestMatchLen = 0;
  for (const project of candidates) {
    const projectPaths: string[] = [];
    if (project.path) projectPaths.push(project.path);
    for (const ws of project.workspaces ?? []) {
      if (ws?.path) projectPaths.push(ws.path);
    }
    for (const candidatePath of projectPaths) {
      const normalizedBase = candidatePath.replace(/\\/g, '/').replace(/\/+$/, '');
      if (!normalizedBase) continue;
      if (normalized === normalizedBase || normalized.startsWith(`${normalizedBase}/`)) {
        if (normalizedBase.length > bestMatchLen) {
          bestMatch = project;
          bestMatchLen = normalizedBase.length;
        }
      }
    }
  }
  return bestMatch;
}

function getArtifactProjectCandidates(): ProjectModel[] {
  const candidates = [
    ...appController.projects,

    ...(appController.managerProject ? [appController.managerProject] : []),
  ];
  return [...new Set(candidates)];
}

function normalizedPathPrefixLength(filePath: string, basePath: string | undefined): number {
  if (!basePath) return 0;
  const normalizedFilePath = filePath.replace(/\\/g, '/');
  const normalizedBasePath = basePath.replace(/\\/g, '/').replace(/\/+$/, '');
  if (!normalizedBasePath) return 0;
  return normalizedFilePath === normalizedBasePath ||
    normalizedFilePath.startsWith(`${normalizedBasePath}/`)
    ? normalizedBasePath.length
    : 0;
}

export function resolveArtifactSourceWorkspace(
  item: ArtifactPathReference,
  fullPath: string,
  fallbackWorkspace?: WorkspaceModel | null,
): WorkspaceModel | undefined {
  const taskProject = findArtifactProject(item.taskSessionId);
  const taskWorkspace = taskProject?.findWorkspaceBySessionId(item.taskSessionId);
  if (taskWorkspace) return taskWorkspace;

  let bestWorkspace: WorkspaceModel | undefined;
  let bestPrefixLength = 0;
  for (const project of getArtifactProjectCandidates()) {
    for (const workspace of project.workspaces ?? []) {
      const prefixLength = normalizedPathPrefixLength(fullPath, workspace.path);
      if (prefixLength > bestPrefixLength) {
        bestWorkspace = workspace;
        bestPrefixLength = prefixLength;
      }
    }

    const projectPrefixLength = normalizedPathPrefixLength(fullPath, project.path);
    const projectWorkspace =
      project.baseWorkspace ?? project.activeWorkspace ?? project.workspaces[0];
    if (projectWorkspace && projectPrefixLength > bestPrefixLength) {
      bestWorkspace = projectWorkspace;
      bestPrefixLength = projectPrefixLength;
    }
  }

  return bestWorkspace ?? fallbackWorkspace ?? undefined;
}

function getVerdentProjectsRootFromPath(filePath: string): string | undefined {
  const normalized = filePath.replace(/\\/g, '/');
  const marker = '/.verdent/workspace/';
  const markerIndex = normalized.indexOf(marker);
  if (markerIndex === -1) return undefined;
  // return `${normalized.slice(0, markerIndex)}/.verdent/verdent-projects`;
  return filePath;
}

function isDirectVerdentWorkspacePath(filePath: string, workspacePath: string): boolean {
  const normalizedFilePath = filePath.replace(/\\/g, '/');
  const normalizedWorkspacePath = workspacePath.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalizedFilePath.startsWith(`${normalizedWorkspacePath}/`);
}

/**
 * Resolve the full absolute path for an artifact item by looking up the task
 * session's workspace/project path. Returns the original filePath if it is
 * already absolute or no base path can be determined.
 */
export function resolveArtifactFilePath(item: ArtifactPathReference): string {
  const taskProject = findArtifactProject(item.taskSessionId);
  const taskWorkspace = taskProject?.findWorkspaceBySessionId(item.taskSessionId);
  const base = taskWorkspace?.path ?? taskProject?.path ?? '';
  const normalizedFilePath = item.filePath.replace(/\\/g, '/');
  if (base && isDirectVerdentWorkspacePath(item.filePath, base)) {
    return item.filePath;
  }
  // A relative path already scoped to this session's own subfolder (e.g.
  // `${sessionId}/foo.md`) lives directly under the workspace root and must
  // not be redirected to the verdent-projects "new project" convention below.
  const isSessionScopedRelativePath =
    normalizedFilePath === item.taskSessionId ||
    normalizedFilePath.startsWith(`${item.taskSessionId}/`);
  if (!isSessionScopedRelativePath) {
    const projectsRoot = getVerdentProjectsRootFromPath(base);
    if (projectsRoot) {
      const projectRelativePath = normalizedFilePath.includes('/')
        ? normalizedFilePath
        : `new-project/${normalizedFilePath}`;
      return resolveRelativeArtifactPath(projectsRoot, projectRelativePath);
    }
  }
  return resolveRelativeArtifactPath(base, item.filePath);
}
