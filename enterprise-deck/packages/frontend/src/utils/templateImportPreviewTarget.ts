export interface TemplateImportPreviewTarget {
  projectId: number;
}

export function isTemplateImportPreviewTargetActive(
  route: unknown,
  target: TemplateImportPreviewTarget,
): boolean {
  if (!route || typeof route !== 'object') {
    return false;
  }
  const record = route as Record<string, unknown>;
  if (record.kind !== 'project-task') {
    return false;
  }
  return record.projectId === target.projectId;
}
