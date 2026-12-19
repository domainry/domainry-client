/**
 * Helpers for deriving and resolving the fallback default-project name used
 * when the user sends a message from the empty new-task input without
 * picking an existing project.
 *
 * `deriveFallbackBaseName` distills the prompt into a short slug.
 * `resolveAvailableFallbackName` walks `${base}`, `${base}-1`, `${base}-2`, ...
 * skipping any candidate that either
 *   1. collides with an already-registered project's path on the renderer, or
 *   2. collides with an actual on-disk directory under `defaultDir`
 *      (validated via `ipcService.projects.validateProjectName`, which
 *      reads the directory entries on the main process).
 *
 * If we exhaust the linear suffix search (defensive cap), we fall back to a
 * timestamp suffix to guarantee progress.
 */
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import { joinPathSegments } from '@/utils/filePath';

const MAX_LINEAR_ATTEMPTS = 100;

export function deriveFallbackBaseName(promptText: string): string {
  return (
    promptText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join('-')
      .slice(0, 30) || 'new-project'
  );
}

interface ResolveArgs {
  baseName: string;
  defaultDir: string;
}

interface ResolvedName {
  name: string;
  path: string;
}

export async function resolveAvailableFallbackName({
  baseName,
  defaultDir,
}: ResolveArgs): Promise<ResolvedName> {
  const registeredPaths = new Set(appController.projects.map(p => p.path));

  const candidateAt = (i: number) => (i === 0 ? baseName : `${baseName}-${i}`);

  for (let i = 0; i < MAX_LINEAR_ATTEMPTS; i++) {
    const name = candidateAt(i);
    const candidatePath = joinPathSegments(defaultDir, name);

    if (registeredPaths.has(candidatePath)) continue;

    let isAvailable = true;
    try {
      const result = await ipcService.projects.validateProjectName(name, defaultDir);
      if (!result.valid && result.error === 'NAME_EXISTS') {
        isAvailable = false;
      }
      // For other validation errors (e.g. INVALID_CHARACTERS) the base name
      // came from prompt text we already sanitized, so treat as available
      // and let project creation surface any real failure.
    } catch {
      // IPC failed — fall back to the renderer-only check we already did.
    }

    if (isAvailable) {
      return { name, path: candidatePath };
    }
  }

  const timestampName = `${baseName}-${Date.now()}`;
  return { name: timestampName, path: joinPathSegments(defaultDir, timestampName) };
}
