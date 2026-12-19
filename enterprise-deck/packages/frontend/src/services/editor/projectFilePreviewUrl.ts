import type { ProjectSourceKind } from '../../models/projectSource';
import { URI } from '../../platform/common/uri';

export interface ProjectFilePreviewTarget {
  filePath: string;
  projectId: number;
  projectSource: ProjectSourceKind;
}

export async function resolveProjectFilePreviewUrl({
  filePath,
  projectSource,
}: ProjectFilePreviewTarget): Promise<string> {
  if (projectSource !== 'local') throw new Error('Cloud files are no longer supported');

  return URI.file(filePath).toString();
}
