/**
 * Git Decoration Provider
 * Provides Git status decorations for files and folders (lazy mode)
 *
 * Decorations are computed on-demand when the tree renders visible nodes,
 * instead of eagerly iterating all changed files.
 */

import type { GitFileChange } from '@verdent/shared';
import { BaseService, Injectable } from '@verdent/service-store-sdk';
import debugFactory from 'debug';
import { Emitter } from '../../platform/common/events';
import type { IDecoration, IDecorationProvider } from '../../platform/common/decorations';
import { GitDecorationColors, GitDecorationLetters } from '../../platform/common/decorations';
import { URI } from '../../platform/common/uri';
import { GIT_DECORATION_PROVIDER } from '../../constants/fileExplorerTokens';
import { toPosixPath } from '../../utils/filePath';

const log = debugFactory('verdent:git-decoration');

@Injectable({ identifier: GIT_DECORATION_PROVIDER })
export class GitDecorationProvider extends BaseService implements IDecorationProvider {
  private gitStatus = new Map<string, GitFileChange>();
  private dirtyDirs = new Set<string>();
  private _version = 0;

  private readonly _onDidChangeDecorations = new Emitter<URI[]>();
  readonly onDidChangeDecorations = this._onDidChangeDecorations.event;

  get version(): number {
    return this._version;
  }

  provideDecoration(uri: URI): IDecoration | undefined {
    const path = uri.path;

    const change = this.gitStatus.get(path);
    if (change) {
      return {
        color: this.getColor(change.status),
        letter: this.getLetter(change.status),
        tooltip: this.getTooltip(change),
        badge: change.staged ? 'S' : undefined,
        weight: 10,
      };
    }

    if (this.dirtyDirs.has(path)) {
      return {
        color: GitDecorationColors.MODIFIED,
        letter: undefined,
        tooltip: 'Contains Git changes',
        weight: 5,
      };
    }

    return undefined;
  }

  updateGitStatus(changes: GitFileChange[], workingDir: string): void {
    this.gitStatus.clear();
    this.dirtyDirs.clear();

    const normalizedWorkingDir = toPosixPath(workingDir);
    const workingDirUriPath = URI.file(normalizedWorkingDir).path;

    for (const change of changes) {
      const absolutePath = toPosixPath(`${normalizedWorkingDir}/${change.path}`);
      const uriPath = URI.file(absolutePath).path;
      this.gitStatus.set(uriPath, change);

      let current = uriPath;
      while (true) {
        const lastSlash = current.lastIndexOf('/');
        if (lastSlash <= 0) break;
        current = current.substring(0, lastSlash);
        if (current === workingDirUriPath) break;
        if (this.dirtyDirs.has(current)) break;
        this.dirtyDirs.add(current);
      }
    }

    log('updateGitStatus workingDir:%s changes:%d', normalizedWorkingDir, changes.length);

    this._version++;
  }

  clear(): void {
    this.gitStatus.clear();
    this.dirtyDirs.clear();
    this._version++;
  }

  private getColor(status: GitFileChange['status']): string {
    switch (status) {
      case 'modified':
        return GitDecorationColors.MODIFIED;
      case 'added':
        return GitDecorationColors.ADDED;
      case 'untracked':
        return GitDecorationColors.UNTRACKED;
      case 'deleted':
        return GitDecorationColors.DELETED;
      case 'renamed':
        return GitDecorationColors.RENAMED;
      case 'conflicted':
        return GitDecorationColors.CONFLICTED;
      default:
        return GitDecorationColors.MODIFIED;
    }
  }

  private getLetter(status: GitFileChange['status']): string {
    switch (status) {
      case 'modified':
        return GitDecorationLetters.MODIFIED;
      case 'added':
        return GitDecorationLetters.ADDED;
      case 'deleted':
        return GitDecorationLetters.DELETED;
      case 'renamed':
        return GitDecorationLetters.RENAMED;
      case 'untracked':
        return GitDecorationLetters.UNTRACKED;
      case 'conflicted':
        return GitDecorationLetters.CONFLICTED;
      default:
        return GitDecorationLetters.MODIFIED;
    }
  }

  private getTooltip(change: GitFileChange): string {
    const status = change.status.charAt(0).toUpperCase() + change.status.slice(1);
    const staged = change.staged ? ' (staged)' : '';
    return `Git: ${status}${staged}`;
  }

  dispose(): void {
    this.gitStatus.clear();
    this.dirtyDirs.clear();
    this._onDidChangeDecorations.dispose();
  }
}
