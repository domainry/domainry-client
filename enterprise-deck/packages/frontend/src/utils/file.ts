export const extractProjectName = (path: string): string => {
  if (!path) return '';
  // Remove trailing slash to avoid empty segments
  const cleanPath = path.replace(/[/\\]$/, '');
  // Split by both separators to cover cross-platform paths
  const segments = cleanPath.split(/[/\\]/);
  return segments[segments.length - 1] || '';
};

export const shortPath = (path: string | undefined, keepLastParts = 2): string => {
  if (!path) return '';

  let formattedPath = path;

  // Replace home directory patterns with ~
  // Common patterns: /Users/username, /home/username, C:\Users\username
  if (formattedPath.match(/^\/Users\/[^/]+/)) {
    formattedPath = formattedPath.replace(/^\/Users\/[^/]+/, '~');
  } else if (formattedPath.match(/^\/home\/[^/]+/)) {
    formattedPath = formattedPath.replace(/^\/home\/[^/]+/, '~');
  } else if (formattedPath.match(/^[A-Z]:\\Users\\[^\\]+/)) {
    formattedPath = formattedPath.replace(/^[A-Z]:\\Users\\[^\\]+/, '~');
  }

  // If still too long, hide middle part
  if (formattedPath.length > 30) {
    const separator = formattedPath.includes('\\') ? '\\' : '/';
    const parts = formattedPath.split(separator);
    const minParts = keepLastParts + 1;
    if (parts.length > minParts) {
      // Keep first part (~ or root), last keepLastParts parts, and replace middle with ...
      const firstPart = parts[0] || '';
      const lastParts = parts.slice(-keepLastParts).join(separator);
      formattedPath = `${firstPart}${separator}...${separator}${lastParts}`;
    }
  }

  return formattedPath;
};
