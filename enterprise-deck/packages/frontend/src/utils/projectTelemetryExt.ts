import type { ProjectModel } from '@/models/ProjectModel';
import type { ProjectSourceKind } from '@/models/projectSource';

interface ProjectTelemetryExtOptions {
  includeBackendField?: boolean;
}

function resolveIsWithBackend(project: ProjectModel | undefined): boolean | '' {
  if (project?.settings?.deploymentType === 'fullstack') return true;
  if (project?.settings?.deploymentType === 'static') return false;
  return '';
}

export function buildProjectTelemetryExt(
  project: ProjectModel | undefined,
  options: ProjectTelemetryExtOptions = {},
): Record<string, string | boolean> {
  const ext: Record<string, string | boolean> = {};
  if (project?.name) {
    ext.project_name = project.name;
  }
  if (project) {
    ext.project_from_source = project.settings?.provider === 'github' ? 'github' : 'local';
  }
  const sourceTemplateId = project?.settings?.sourceTemplateId?.trim();
  if (sourceTemplateId) {
    ext.project_from_template = sourceTemplateId;
  }
  if (options.includeBackendField) {
    ext.is_with_backend = resolveIsWithBackend(project);
  }
  return ext;
}

export function resolveProjectTelemetryFrom(
  sourceKind: ProjectSourceKind | undefined,
): 'cloud_agent' | 'local_agent' {
  return 'local_agent';
}
