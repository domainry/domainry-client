function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function stripWindowsDriveLeadingSlash(path: string): string {
  return /^\/[a-zA-Z]:[/\\]/.test(path) ? path.slice(1) : path;
}

export function getLocalFilePath(source: string): string | null {
  if (/^file:\/\//i.test(source)) {
    try {
      return stripWindowsDriveLeadingSlash(decodePath(new URL(source).pathname));
    } catch {
      return null;
    }
  }

  if (/^verdent-preview:\/\//i.test(source)) {
    const path = decodePath(source.replace(/^verdent-preview:\/\//i, ''));
    return stripWindowsDriveLeadingSlash(path);
  }

  if (/^[a-zA-Z]:[/\\]/.test(source) || source.startsWith('/')) {
    return decodePath(source);
  }

  return null;
}
