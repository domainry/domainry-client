import type { RepoNode, RepoTree } from '@verdent/shared';
import { action, computed, makeObservable, observable } from 'mobx';

import { ipcService } from '../services/IPCService';
import { logTransportTrace } from '../services/transportDebug';
import { GitModel } from './GitModel';
import type { ModelTransport } from './modelTransport';
import {
  resolveMultiRepoModelTransport,
  type MultiRepoModelTransport,
} from './resolveModelTransport';

function flattenRepoNodes(nodes: readonly RepoNode[]): RepoNode[] {
  const result: RepoNode[] = [];
  for (const node of nodes) {
    result.push(node);
    if (node.children.length > 0) {
      result.push(...flattenRepoNodes(node.children));
    }
  }
  return result;
}

function findRepoNode(nodes: readonly RepoNode[], repoPath: string): RepoNode | undefined {
  for (const node of nodes) {
    if (node.gitRepoPath === repoPath) {
      return node;
    }
    const childNode = findRepoNode(node.children, repoPath);
    if (childNode) {
      return childNode;
    }
  }
  return undefined;
}

export class MultiRepoModel {
  repoTree: RepoTree = {
    version: 0,
    generatedAt: 0,
    roots: [],
  };

  activeGitRepoPath: string | null = null;
  activeGitModel: GitModel;

  private gitModels = new Map<string, GitModel>();
  private initialized = false;

  constructor(
    private readonly projectId: number,
    private readonly defaultWorkingDir: string,
    transport: MultiRepoModelTransport = ipcService,
  ) {
    this.transport = resolveMultiRepoModelTransport(transport);
    this.activeGitModel = this.getOrCreateGitModel(defaultWorkingDir);

    makeObservable(this, {
      repoTree: observable.ref,
      activeGitRepoPath: observable,
      activeGitModel: observable.ref,
      allRepoNodes: computed,
      hasMultipleRepos: computed,
      totalChangeCount: computed,
      setRepoTree: action,
      selectRepo: action,
    });
  }

  private readonly transport: Pick<ModelTransport, 'git' | 'gitRepo' | 'file'>;

  get allRepoNodes(): readonly RepoNode[] {
    return flattenRepoNodes(this.repoTree.roots);
  }

  get hasMultipleRepos(): boolean {
    return this.allRepoNodes.length > 1;
  }

  get totalChangeCount(): number {
    if (this.allRepoNodes.length === 0) {
      return this.getRepoOwnChangeCount(this.activeGitRepoPath ?? this.defaultWorkingDir);
    }
    return this.allRepoNodes.reduce((total, node) => {
      return total + this.getRepoOwnChangeCount(node.gitRepoPath);
    }, 0);
  }

  getRepoTreeChangeCount(repoPath: string): number {
    const node = findRepoNode(this.repoTree.roots, repoPath);
    if (!node) {
      return this.getRepoOwnChangeCount(repoPath);
    }
    return this.getNodeTreeChangeCount(node);
  }

  getRepoOwnChangeCount(repoPath: string): number {
    const model = this.getOrCreateGitModel(repoPath);
    return model.staged.length + model.allUnstaged.length;
  }

  async refreshRepoTree(force = false): Promise<void> {
    if (this.initialized && !force) return;
    this.initialized = true;

    try {
      const repoTree = await this.transport.gitRepo.getTree(this.projectId, this.defaultWorkingDir);
      console.debug(
        '[MultiRepoModel] refreshRepoTree result:',
        'roots:',
        repoTree.roots.length,
        'nodes:',
        flattenRepoNodes(repoTree.roots).map(n => n.gitRepoPath),
        'version:',
        repoTree.version,
      );
      this.applyRepoTree(repoTree);
    } catch (error) {
      console.warn('[MultiRepoModel] Failed to refresh repo tree:', error);
      this.initialized = false;
    }
  }

  setRepoTree(repoTree: RepoTree): void {
    this.applyRepoTree(repoTree);
  }

  selectRepo(gitRepoPath: string): void {
    if (this.activeGitRepoPath === gitRepoPath) return;
    this.activeGitRepoPath = gitRepoPath;
    this.activeGitModel = this.getOrCreateGitModel(gitRepoPath);
  }

  private applyRepoTree(repoTree: RepoTree): void {
    this.repoTree = repoTree;

    const allNodes = flattenRepoNodes(repoTree.roots);
    const currentPaths = new Set(allNodes.map(n => n.gitRepoPath));

    for (const key of this.gitModels.keys()) {
      if (!currentPaths.has(key) && key !== this.defaultWorkingDir) {
        const model = this.gitModels.get(key);
        model?.destroy();
        this.gitModels.delete(key);
      }
    }

    for (const node of allNodes) {
      const model = this.getOrCreateGitModel(node.gitRepoPath);
      void model.refresh();
    }

    if (this.activeGitRepoPath && currentPaths.has(this.activeGitRepoPath)) {
      return;
    }

    const newActive = allNodes.length > 0 ? allNodes[0].gitRepoPath : null;
    if (newActive && newActive !== this.activeGitRepoPath) {
      this.activeGitRepoPath = newActive;
      this.activeGitModel = this.getOrCreateGitModel(newActive);
    }
  }

  getGitModel(repoPath: string): GitModel {
    return this.getOrCreateGitModel(repoPath);
  }

  private getNodeTreeChangeCount(node: RepoNode): number {
    return node.children.reduce((total, child) => {
      return total + this.getNodeTreeChangeCount(child);
    }, this.getRepoOwnChangeCount(node.gitRepoPath));
  }

  private getOrCreateGitModel(repoPath: string): GitModel {
    const existing = this.gitModels.get(repoPath);
    if (existing) return existing;

    logTransportTrace('MultiRepoModel.createGitModel', {
      projectId: this.projectId,
      repoPath,
      defaultWorkingDir: this.defaultWorkingDir,
      transport: this.transport,
    });
    const model = new GitModel(this.projectId, repoPath, this.transport);
    this.gitModels.set(repoPath, model);
    return model;
  }

  destroy(): void {
    for (const model of this.gitModels.values()) {
      model.destroy();
    }
    this.gitModels.clear();
  }
}
