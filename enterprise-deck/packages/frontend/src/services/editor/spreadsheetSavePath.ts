import type { ModelTransport } from '../../models/modelTransport';

export async function resolveAvailableXlsxPath(options: {
  sourcePath: string;
  projectId: number;
  file: Pick<ModelTransport, 'file'>['file'];
  includeOriginalName?: boolean;
}): Promise<string> {
  const stem = options.sourcePath.replace(/\.xls(?:x|m)?$/i, '').replace(/\.csv$/i, '');
  const startIndex = options.includeOriginalName ? 0 : 1;
  for (let index = startIndex; ; index++) {
    const suffix = index === 0 ? '' : ` (${index})`;
    const candidate = `${stem}${suffix}.xlsx`;
    const stat = await options.file.getFileStat(options.projectId, candidate);
    if (!stat) return candidate;
  }
}