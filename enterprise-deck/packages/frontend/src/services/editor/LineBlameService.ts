import type { BlameLineInfo, FileBlameResult, GitDiffHunk } from '@verdent/shared';
import * as monaco from 'monaco-editor';
import type { ModelTransport } from '../../models/modelTransport';
import { ipcService } from '../IPCService';

const BLAME_CSS_CLASS = 'verdent-line-blame';
const DEBOUNCE_DELAY = 300;
const LRU_MAX_SIZE = 50;
const STYLE_ELEMENT_ID = 'verdent-line-blame-style';

const gravatarHashCache = new Map<string, string>();

async function getGravatarHash(email: string): Promise<string> {
  const cached = gravatarHashCache.get(email);
  if (cached) return cached;
  const data = new TextEncoder().encode(email);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  gravatarHashCache.set(email, hex);
  return hex;
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) return `${years} year${years > 1 ? 's' : ''} ago`;
  if (months > 0) return `${months} month${months > 1 ? 's' : ''} ago`;
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  return 'just now';
}

function formatAbsoluteTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBlameText(info: BlameLineInfo): string {
  if (info.isUncommitted) {
    return 'You, Uncommitted changes';
  }
  const time = formatRelativeTime(info.authorTime);
  const firstLine = info.summary.split('\n')[0].trim().replace(/\s+/g, ' ');
  const message = firstLine.length > 50 ? `${firstLine.slice(0, 47).trim()}...` : firstLine;
  return `${info.author}, ${time} · ${message}`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeMarkdown(str: string): string {
  return str.replace(/[[\]()\\`*_{}#+\-!|~>]/g, '\\$&');
}

interface CacheEntry {
  data: FileBlameResult;
  timestamp: number;
}

const BLAME_CACHE_TTL = 5 * 60 * 1000;
const DIFF_CACHE_TTL = 5 * 60 * 1000;

class BlameCache {
  private cache = new Map<string, CacheEntry>();
  private maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = maxSize;
  }

  private makeKey(projectId: number, workingDir: string, filePath: string): string {
    return `${projectId}:${workingDir}:${filePath}`;
  }

  get(projectId: number, workingDir: string, filePath: string): FileBlameResult | undefined {
    const key = this.makeKey(projectId, workingDir, filePath);
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.timestamp > BLAME_CACHE_TTL) {
      this.cache.delete(key);
      return undefined;
    }
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data;
  }

  set(projectId: number, workingDir: string, filePath: string, data: FileBlameResult): void {
    const key = this.makeKey(projectId, workingDir, filePath);
    this.cache.delete(key);
    if (this.cache.size >= this.maxSize) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) {
        this.cache.delete(oldest);
      }
    }
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  invalidate(projectId: number, workingDir: string, filePath: string): void {
    const key = this.makeKey(projectId, workingDir, filePath);
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }
}

interface LineDiffPair {
  previous: string | null;
  current: string | null;
}

function extractLinePair(hunk: GitDiffHunk, targetNewLine: number): LineDiffPair | null {
  const rawLines = hunk.content.split('\n');
  const lines =
    rawLines.length > 0 && rawLines[rawLines.length - 1] === '' ? rawLines.slice(0, -1) : rawLines;
  const removed: string[] = [];
  const added: string[] = [];

  for (const line of lines) {
    if (line.startsWith('-')) {
      removed.push(line.slice(1));
    } else if (line.startsWith('+')) {
      added.push(line.slice(1));
    }
  }

  const offsetInHunk = targetNewLine - hunk.newStart;
  if (offsetInHunk < 0 || offsetInHunk >= added.length) return null;

  const currentLine = added[offsetInHunk];
  const previousLine = offsetInHunk < removed.length ? removed[offsetInHunk] : null;

  return { previous: previousLine, current: currentLine };
}

interface RemoteInfo {
  url: string;
  service: string;
  path: string;
}

async function getAvatarUrl(email: string): Promise<string> {
  const lower = email.toLowerCase().trim();
  const ghNoreply = lower.match(/^(\d+)\+.+@users\.noreply\.github\.com$/);
  if (ghNoreply) {
    return `https://avatars.githubusercontent.com/u/${ghNoreply[1]}?s=64`;
  }
  const emailHash = await getGravatarHash(lower);
  return `https://www.gravatar.com/avatar/${emailHash}?s=64&d=robohash`;
}

function buildCommitUrl(remote: RemoteInfo, sha: string): string | null {
  switch (remote.service) {
    case 'github':
      return `https://github.com/${remote.path}/commit/${sha}`;
    case 'gitlab':
      return `https://gitlab.com/${remote.path}/-/commit/${sha}`;
    case 'bitbucket':
      return `https://bitbucket.org/${remote.path}/commits/${sha}`;
    default:
      return null;
  }
}

function buildIssueUrl(remote: RemoteInfo, issueNumber: string): string | null {
  switch (remote.service) {
    case 'github':
      return `https://github.com/${remote.path}/issues/${issueNumber}`;
    case 'gitlab':
      return `https://gitlab.com/${remote.path}/-/issues/${issueNumber}`;
    case 'bitbucket':
      return `https://bitbucket.org/${remote.path}/issues/${issueNumber}`;
    default:
      return null;
  }
}

function autolinkMessage(text: string, remote: RemoteInfo | null): string {
  if (!remote) return text;
  return text.replace(/\\#(\d+)/g, (_match, num: string) => {
    const url = buildIssueUrl(remote, num);
    if (!url) return _match;
    return `[#${num}](${url})`;
  });
}

const remoteInfoCache = new Map<string, Promise<RemoteInfo | null>>();

const diffCache = new Map<string, { promise: Promise<GitDiffHunk[]>; timestamp: number }>();
const DIFF_CACHE_MAX_SIZE = 30;

function getDiffCacheKey(workingDir: string, sha: string, filePath: string): string {
  return `${workingDir}:${sha}:${filePath}`;
}

function evictDiffCache(): void {
  const now = Date.now();
  for (const [key, entry] of diffCache) {
    if (now - entry.timestamp > DIFF_CACHE_TTL) {
      diffCache.delete(key);
    }
  }
  if (diffCache.size >= DIFF_CACHE_MAX_SIZE) {
    const oldest = diffCache.keys().next().value;
    if (oldest !== undefined) diffCache.delete(oldest);
  }
}

function ensureStyleElement(): void {
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .${BLAME_CSS_CLASS} {
      color: var(--text-quaternary-v2, #6b7280) !important;
      font-style: italic;
      font-size: 12px;
      white-space: nowrap;
      pointer-events: none;
    }
  `;
  document.head.appendChild(style);
}

export class LineBlameController {
  private editor: monaco.editor.IStandaloneCodeEditor;
  private projectId: number;
  private workingDir: string;
  private filePath: string;
  private onOpenChanges: ((sha: string, summary: string) => void) | null;
  private onOpenPreviousRevision: ((sha: string, filePath: string) => void) | null = null;
  private decorationCollection: monaco.editor.IEditorDecorationsCollection | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private abortController: AbortController | null = null;
  private currentLineNumber = -1;
  private disposed = false;
  private copyShaCommandId: string | null = null;
  private openChangesCommandId: string | null = null;
  private openRemoteCommandId: string | null = null;
  private openPreviousCommandId: string | null = null;
  private commandDisposables: monaco.IDisposable[] = [];
  private currentBlameInfo: { lineNumber: number; maxColumn: number; info: BlameLineInfo } | null =
    null;
  private hoverDisposable: monaco.IDisposable | null = null;
  private blurDisposable: monaco.IDisposable | null = null;
  private focusDisposable: monaco.IDisposable | null = null;
  private remoteInfo: RemoteInfo | null = null;
  private readonly gitTransport: Pick<ModelTransport, 'git'>['git'];
  private readonly modelUri: string;

  private static cache = new BlameCache(LRU_MAX_SIZE);

  constructor(
    editor: monaco.editor.IStandaloneCodeEditor,
    projectId: number,
    workingDir: string,
    filePath: string,
    onOpenChanges?: (sha: string, summary: string) => void,
    onOpenPreviousRevision?: (sha: string, filePath: string) => void,
    transport?: Pick<ModelTransport, 'git'>,
  ) {
    this.editor = editor;
    this.projectId = projectId;
    this.workingDir = workingDir;
    this.filePath = filePath;
    this.gitTransport = transport?.git ?? ipcService.git;
    this.onOpenChanges = onOpenChanges ?? null;
    this.onOpenPreviousRevision = onOpenPreviousRevision ?? null;
    this.modelUri = editor.getModel()?.uri.toString() ?? '';
    ensureStyleElement();
    this.clearStaleDecorations(editor);
    this.decorationCollection = editor.createDecorationsCollection([]);
    this.blurDisposable = editor.onDidBlurEditorText(() => {
      if (document.hasFocus()) {
        this.clearDecoration();
        this.currentLineNumber = -1;
      }
    });
    this.focusDisposable = editor.onDidFocusEditorText(() => {
      const position = this.editor.getPosition();
      if (position && this.currentLineNumber !== position.lineNumber) {
        this.currentLineNumber = position.lineNumber;
        if (!this.dirty) {
          void this.updateBlameDecoration(position.lineNumber);
        }
      }
    });
    this.registerCommands();
    this.registerHoverProvider();
    this.loadRemoteInfo();
  }

  private registerCommands(): void {
    const uid = `${Date.now()}.${Math.random()}`;

    this.copyShaCommandId = `verdent.lineBlame.copySha.${uid}`;
    this.commandDisposables.push(
      monaco.editor.addCommand({
        id: this.copyShaCommandId,
        run: (_accessor: unknown, sha: string) => {
          void navigator.clipboard.writeText(sha);
        },
      }),
    );

    if (this.onOpenChanges) {
      const handler = this.onOpenChanges;
      this.openChangesCommandId = `verdent.lineBlame.openChanges.${uid}`;
      this.commandDisposables.push(
        monaco.editor.addCommand({
          id: this.openChangesCommandId,
          run: (_accessor: unknown, sha: string, summary: string) => {
            handler(sha, summary);
          },
        }),
      );
    }

    this.openRemoteCommandId = `verdent.lineBlame.openRemote.${uid}`;
    this.commandDisposables.push(
      monaco.editor.addCommand({
        id: this.openRemoteCommandId,
        run: (_accessor: unknown, url: string) => {
          void ipcService.file.openExternal(url);
        },
      }),
    );

    if (this.onOpenPreviousRevision) {
      const handler = this.onOpenPreviousRevision;
      this.openPreviousCommandId = `verdent.lineBlame.openPrevious.${uid}`;
      this.commandDisposables.push(
        monaco.editor.addCommand({
          id: this.openPreviousCommandId,
          run: (_accessor: unknown, sha: string, filePath: string) => {
            handler(sha, filePath);
          },
        }),
      );
    }
  }

  private loadRemoteInfo(): void {
    if (this.projectId <= 0 || !this.workingDir) return;
    const cacheKey = `${this.projectId}:${this.workingDir}`;
    let cached = remoteInfoCache.get(cacheKey);
    if (!cached) {
      cached = this.gitTransport.getRemoteInfo(this.projectId, this.workingDir).catch(() => null);
      remoteInfoCache.set(cacheKey, cached);
    }
    void cached.then(info => {
      if (!this.disposed) {
        this.remoteInfo = info;
      }
    });
  }

  private registerHoverProvider(): void {
    const model = this.editor.getModel();
    if (!model) return;
    this.hoverDisposable = monaco.languages.registerHoverProvider(model.getLanguageId(), {
      provideHover: async (_model, position) => {
        if (_model.uri.toString() !== model.uri.toString()) return null;
        const blame = this.currentBlameInfo;
        if (!blame) return null;
        if (position.lineNumber !== blame.lineNumber) return null;
        if (position.column < blame.maxColumn) return null;

        let linePair: LineDiffPair | null = null;
        if (!blame.info.isUncommitted) {
          const hunks = await this.fetchLineDiff(blame.info.sha, blame.info.filename);
          const originalLine = blame.info.originalLineNumber || blame.lineNumber;
          const targetHunk =
            hunks.find(h => originalLine >= h.newStart && originalLine < h.newStart + h.newLines) ||
            null;
          if (targetHunk) {
            linePair = extractLinePair(targetHunk, originalLine);
          }
        }

        return {
          range: new monaco.Range(
            blame.lineNumber,
            blame.maxColumn,
            blame.lineNumber,
            blame.maxColumn,
          ),
          contents: await this.formatHoverContent(blame.info, linePair),
        };
      },
    });
  }

  private fetchLineDiff(sha: string, originalFilename?: string): Promise<GitDiffHunk[]> {
    const filePath = originalFilename || this.filePath;
    const cacheKey = getDiffCacheKey(this.workingDir, sha, filePath);
    const cached = diffCache.get(cacheKey);
    if (cached) return cached.promise;

    evictDiffCache();
    const promise = this.gitTransport
      .getCommitFileDiffHunks(this.projectId, this.workingDir, sha, filePath)
      .catch(() => {
        diffCache.delete(cacheKey);
        return [] as GitDiffHunk[];
      });
    diffCache.set(cacheKey, { promise, timestamp: Date.now() });
    return promise;
  }

  private async formatHoverContent(
    info: BlameLineInfo,
    linePair: LineDiffPair | null,
  ): Promise<monaco.IMarkdownString[]> {
    if (info.isUncommitted) {
      return [
        {
          value: '<div style="padding: 4px 0;"><em>Uncommitted changes</em></div>',
          supportHtml: true,
          isTrusted: true,
        },
      ];
    }

    const avatarUrl = await getAvatarUrl(info.authorEmail);
    const relativeTime = formatRelativeTime(info.authorTime);
    const absoluteTime = formatAbsoluteTime(info.authorTime);
    const safeAuthor = escapeHtml(info.author);
    const safeSummary = autolinkMessage(escapeMarkdown(info.summary), this.remoteInfo);
    const displaySha = info.sha.slice(0, 8);
    const safeSha = escapeHtml(displaySha);

    const actions: string[] = [];

    // Copy SHA
    if (this.copyShaCommandId) {
      const copyArgs = encodeURIComponent(JSON.stringify([info.sha]));
      actions.push(`[Copy](${`command:${this.copyShaCommandId}?${copyArgs}`})`);
    }

    // Open Changes
    if (this.openChangesCommandId) {
      const changesArgs = encodeURIComponent(JSON.stringify([info.sha, info.summary]));
      actions.push(`[Diff](${`command:${this.openChangesCommandId}?${changesArgs}`})`);
    }

    // Remote
    if (this.openRemoteCommandId && this.remoteInfo) {
      const commitUrl = buildCommitUrl(this.remoteInfo, info.sha);
      if (commitUrl) {
        const remoteArgs = encodeURIComponent(JSON.stringify([commitUrl]));
        actions.push(`[Remote](${`command:${this.openRemoteCommandId}?${remoteArgs}`})`);
      }
    }

    // Previous
    if (this.openPreviousCommandId) {
      const prevPath = info.filename || this.filePath;
      const prevArgs = encodeURIComponent(JSON.stringify([info.sha, prevPath]));
      actions.push(`[Prev](${`command:${this.openPreviousCommandId}?${prevArgs}`})`);
    }

    const infoHtml = [
      `![${safeAuthor}](${avatarUrl}|width=20,height=20)__${safeAuthor}__&nbsp;&nbsp;<span style="opacity:0.6">•</span>&nbsp;&nbsp;${relativeTime}&nbsp;&nbsp;<span style="opacity:0.6">(${absoluteTime})</span>`,
      `\n> ${safeSummary.replace(/\n/g, '\n> ')}`,
      `\n---\n`,
      `\`${safeSha}\`&nbsp;&nbsp;|&nbsp;&nbsp;${actions.join('&nbsp;&nbsp;|&nbsp;&nbsp;')}`,
    ].join('\n');

    const result: monaco.IMarkdownString[] = [
      { value: infoHtml, supportHtml: true, isTrusted: true },
    ];

    if (linePair) {
      const diffLines: string[] = [];
      if (linePair.previous != null) {
        diffLines.push(`-${linePair.previous}`);
      }
      if (linePair.current != null) {
        diffLines.push(`+${linePair.current}`);
      }
      if (diffLines.length > 0) {
        result.push({ value: `\`\`\`diff\n${diffLines.join('\n')}\n\`\`\`` });
      }
    }

    return result;
  }

  private dirty = false;

  onCursorPositionChanged(): void {
    if (this.disposed) return;
    const position = this.editor.getPosition();
    if (!position) return;

    const lineNumber = position.lineNumber;
    if (lineNumber === this.currentLineNumber) return;

    this.clearDecoration();
    this.currentLineNumber = lineNumber;

    if (this.dirty) return;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      void this.updateBlameDecoration(lineNumber);
    }, DEBOUNCE_DELAY);
  }

  onContentChanged(): void {
    this.dirty = true;
    this.clearDecoration();
    this.currentLineNumber = -1;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    LineBlameController.cache.invalidate(this.projectId, this.workingDir, this.filePath);
  }

  onFileSaved(): void {
    this.dirty = false;
    LineBlameController.cache.invalidate(this.projectId, this.workingDir, this.filePath);
    const position = this.editor.getPosition();
    if (position) {
      this.currentLineNumber = position.lineNumber;
      void this.updateBlameDecoration(position.lineNumber);
    }
  }

  private async updateBlameDecoration(lineNumber: number): Promise<void> {
    if (this.disposed) return;
    if (this.projectId <= 0 || !this.workingDir) return;
    const model = this.editor.getModel();
    if (!model || model.uri.toString() !== this.modelUri) return;

    if (this.abortController) {
      this.abortController.abort();
    }
    this.abortController = new AbortController();
    const signal = this.abortController.signal;

    let blameResult = LineBlameController.cache.get(this.projectId, this.workingDir, this.filePath);

    if (!blameResult) {
      try {
        const result = await this.gitTransport.getFileBlame(
          this.projectId,
          this.workingDir,
          this.filePath,
        );
        if (signal.aborted || this.disposed) return;
        blameResult = result;
        LineBlameController.cache.set(this.projectId, this.workingDir, this.filePath, result);
      } catch (error) {
        if (!(error instanceof Error && error.message.includes('no such path'))) {
          console.error('[LineBlame] Failed to fetch blame:', error);
        }
        LineBlameController.cache.set(this.projectId, this.workingDir, this.filePath, {
          filePath: this.filePath,
          lines: {},
        });
        if (signal.aborted || this.disposed) return;
        this.clearDecoration();
        return;
      }
    }

    if (signal.aborted || this.disposed) return;
    const latestModel = this.editor.getModel();
    if (!latestModel || latestModel.uri.toString() !== this.modelUri) return;
    if (lineNumber !== this.currentLineNumber) return;

    const lineInfo = blameResult.lines[lineNumber];
    if (!lineInfo) {
      this.clearDecoration();
      return;
    }

    const text = formatBlameText(lineInfo);
    this.applyDecoration(lineNumber, text, lineInfo);
  }

  private applyDecoration(lineNumber: number, text: string, lineInfo: BlameLineInfo): void {
    const model = this.editor.getModel();
    const maxColumn = model ? model.getLineMaxColumn(lineNumber) : 1;
    this.currentBlameInfo = { lineNumber, maxColumn, info: lineInfo };
    this.decorationCollection?.set([
      {
        range: new monaco.Range(lineNumber, 1, lineNumber, maxColumn),
        options: {
          after: {
            content: `  ${text}`,
            inlineClassName: BLAME_CSS_CLASS,
          },
        },
      },
    ]);
  }

  private clearStaleDecorations(editor: monaco.editor.IStandaloneCodeEditor): void {
    const model = editor.getModel();
    if (!model) return;
    const staleIds = model
      .getAllDecorations()
      .filter(d => d.options.after?.inlineClassName === BLAME_CSS_CLASS)
      .map(d => d.id);
    if (staleIds.length > 0) {
      editor.removeDecorations(staleIds);
    }
  }

  private clearDecoration(): void {
    this.decorationCollection?.set([]);
    this.currentBlameInfo = null;
  }

  dispose(): void {
    this.disposed = true;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.hoverDisposable?.dispose();
    this.hoverDisposable = null;
    this.blurDisposable?.dispose();
    this.blurDisposable = null;
    this.focusDisposable?.dispose();
    this.focusDisposable = null;
    this.commandDisposables.forEach(d => d.dispose());
    this.commandDisposables = [];
    this.clearDecoration();
    this.decorationCollection = null;
  }
}
