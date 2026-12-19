export interface GlobResult {
  files: string[];
  numFiles: number;
  truncated: boolean;
}

export interface GrepContentMatch {
  filePath: string;
  lineNumber: number;
  content: string;
}

export interface GrepContentResult {
  matches: GrepContentMatch[];
  totalMatches: number;
  shownMatches: number;
  truncated: boolean;
}

export interface GrepFileResult {
  files: string[];
  numFiles: number;
  truncated: boolean;
}

export interface ListDirEntry {
  name: string;
  isDir: boolean;
  level: number;
}

export interface ListDirResult {
  directory: string;
  entries: ListDirEntry[];
  totalItems: number;
  dirCount: number;
  fileCount: number;
  truncated: boolean;
  truncateReason?: 'char_limit' | 'entry_limit';
}

export function parseGlobResult(content: string): GlobResult {
  const lines = content.split('\n').filter(line => line.trim());
  const files: string[] = [];
  let truncated = false;

  for (const line of lines) {
    if (line.startsWith('Found ') && line.includes(' matching files')) {
      continue;
    }

    if (line.startsWith('(Results truncated')) {
      truncated = true;
      continue;
    }

    if (line.startsWith('No files found')) {
      return { files: [], numFiles: 0, truncated: false };
    }

    if (line.startsWith('/') || line.match(/^[A-Za-z]:\\/)) {
      files.push(line.trim());
    }
  }

  return {
    files,
    numFiles: files.length,
    truncated,
  };
}

export function parseGrepContentResult(searchPath: string, content: string): GrepContentResult {
  const lines = content.split('\n');
  const matches: GrepContentMatch[] = [];
  let totalMatches = 0;
  let shownMatches = 0;
  let truncated = false;

  if (content.includes('No matching content found')) {
    return { matches: [], totalMatches: 0, shownMatches: 0, truncated: false };
  }

  for (const line of lines) {
    if (!line.trim()) continue;

    const truncateMatch = line.match(/\(Showing (\d+) of (\d+) matches/);
    if (truncateMatch) {
      shownMatches = parseInt(truncateMatch[1], 10);
      totalMatches = parseInt(truncateMatch[2], 10);
      truncated = true;
      continue;
    }

    // 格式1: 行号:内容 (单文件搜索或无路径)
    // 优先匹配，因为更简单且常见
    const singleFileMatch = line.match(/^(\d+):(.*)$/);
    if (singleFileMatch) {
      const [, lineNumStr, matchContent] = singleFileMatch;
      matches.push({
        filePath: searchPath,
        lineNumber: parseInt(lineNumStr, 10),
        content: matchContent,
      });
      continue;
    }

    // 格式2: 绝对路径:行号:内容 (多文件搜索)
    // Unix: /path/to/file:123:content
    // Windows: C:\path\to\file:123:content
    const multiFileMatch = line.match(/^(\/[^:]+|[A-Za-z]:\\[^:]+):(\d+):(.*)$/);
    if (multiFileMatch) {
      const [, filePath, lineNumStr, matchContent] = multiFileMatch;
      matches.push({
        filePath,
        lineNumber: parseInt(lineNumStr, 10),
        content: matchContent,
      });
      continue;
    }
  }

  if (!truncated) {
    shownMatches = matches.length;
    totalMatches = matches.length;
  }

  return {
    matches,
    totalMatches,
    shownMatches,
    truncated,
  };
}

export function parseGrepFileResult(content: string): GrepFileResult {
  const lines = content.split('\n').filter(line => line.trim());
  const files: string[] = [];
  let truncated = false;

  for (const line of lines) {
    if (line.startsWith('Located ')) {
      continue;
    }

    if (line.startsWith('(Results truncated')) {
      truncated = true;
      continue;
    }

    if (line.startsWith('/') || line.match(/^[A-Za-z]:\\/)) {
      files.push(line.trim());
    }
  }

  return {
    files,
    numFiles: files.length,
    truncated,
  };
}

export function parseListDirResult(content: string): ListDirResult {
  const lines = content.split('\n');
  const entries: ListDirEntry[] = [];
  let directory = '';
  let totalItems = 0;
  let dirCount = 0;
  let fileCount = 0;
  let truncated = false;
  let truncateReason: 'char_limit' | 'entry_limit' | undefined;

  for (const line of lines) {
    const dirMatch = line.match(/^Directory:\s*(.+?)\/?$/);
    if (dirMatch) {
      directory = dirMatch[1];
      continue;
    }

    const totalMatch = line.match(
      /^Total:\s*(\d+)(?:\s*of\s*~?(\d+))?\s*items?\s*\((\d+)\s*dirs?,\s*(\d+)\s*files?\)/,
    );
    if (totalMatch) {
      const [, shown, total, dirs, files] = totalMatch;
      totalItems = total ? parseInt(total, 10) : parseInt(shown, 10);
      dirCount = parseInt(dirs, 10);
      fileCount = parseInt(files, 10);
      continue;
    }

    if (line.includes('[TRUNCATED:')) {
      truncated = true;
      if (line.includes('char limit')) {
        truncateReason = 'char_limit';
      } else if (line.includes('showing')) {
        truncateReason = 'entry_limit';
      }
      continue;
    }

    if (line.startsWith('Try:') || line.startsWith('[SCAN ERRORS]')) {
      continue;
    }

    const entryMatch = line.match(/^(\s*)-\s*(.+?)(\/)?$/);
    if (entryMatch) {
      const [, indent, name, dirSlash] = entryMatch;
      const level = indent ? indent.length / 2 : 0;
      entries.push({
        name,
        isDir: !!dirSlash,
        level,
      });
    }
  }

  return {
    directory,
    entries,
    totalItems: totalItems || entries.length,
    dirCount,
    fileCount,
    truncated,
    truncateReason,
  };
}
