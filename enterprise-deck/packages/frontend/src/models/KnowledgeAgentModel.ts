import { makeAutoObservable, runInAction } from 'mobx';
import { ipcService } from '../services/IPCService';
import { ProjectModel } from './ProjectModel';

/**
 * Owns the hidden, user-scoped project used by Knowledge file conversations.
 * Knowledge sessions are ordinary Agent sessions; this model deliberately has
 * no Manager chat state, gateway state, or Manager prompt behavior.
 */
export class KnowledgeAgentModel {
  project: ProjectModel | null = null;
  private initPromise: Promise<ProjectModel> | null = null;
  private userId: string | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  get workspace() {
    return this.project?.baseWorkspace;
  }

  async ensureReady(userId: string): Promise<ProjectModel> {
    if (this.project && this.userId === userId) return this.project;
    if (this.initPromise && this.userId === userId) return await this.initPromise;

    this.destroy();
    this.userId = userId;
    const request = ipcService.projects
      .getOrCreateKnowledgeAgent(userId)
      .then(projectData => {
        if (this.userId !== userId) {
          throw new Error('Knowledge Agent project owner changed while loading');
        }
        const project = new ProjectModel(projectData, { source: 'local' });
        runInAction(() => {
          this.project = project;
        });
        return project;
      })
      .finally(() => {
        if (this.initPromise === request) this.initPromise = null;
      });
    this.initPromise = request;
    return await request;
  }

  destroy(): void {
    this.project?.destroy();
    this.project = null;
    this.initPromise = null;
    this.userId = null;
  }
}
