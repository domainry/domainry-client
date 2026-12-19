import type { ProjectModel } from './ProjectModel';
import type { ProjectRef, ProjectSourceKind, SessionRef } from './projectSource';
import type { SessionModel } from './SessionModel';

interface ProjectCollectionAccessors {
  projectGroups(): ProjectModel[][];
  systemProjects(): ProjectModel[];
  managerProject(): ProjectModel | null;
  managerSession(): SessionModel | undefined;
}

export class ProjectCollectionModel {
  constructor(private readonly accessors: ProjectCollectionAccessors) {}

  getProjectsBySource(source: ProjectSourceKind): ProjectModel[] {
    return this.accessors
      .projectGroups()
      .flat()
      .filter(project => project.sourceKind === source);
  }

  getProject(ref: ProjectRef): ProjectModel | undefined {
    return (
      this.getProjectsBySource(ref.source).find(project => project.id === ref.projectId) ??
      this.accessors
        .systemProjects()
        .find(project => project.sourceKind === ref.source && project.id === ref.projectId)
    );
  }

  getProjectByKey(key: string): ProjectModel | undefined {
    return [...this.accessors.projectGroups().flat(), ...this.accessors.systemProjects()].find(
      project => project.key === key,
    );
  }

  findSession(ref: SessionRef): SessionModel | undefined {
    if (ref.source === 'local') {
      const managerProject = this.accessors.managerProject();
      if (managerProject?.id === ref.projectId) {
        const managerSession = this.accessors.managerSession();
        if (managerSession?.id === ref.sessionId) return managerSession;
        return managerProject.findSessionById(ref.sessionId);
      }
    }
    return this.getProject(ref)?.findSessionById(ref.sessionId);
  }
}
