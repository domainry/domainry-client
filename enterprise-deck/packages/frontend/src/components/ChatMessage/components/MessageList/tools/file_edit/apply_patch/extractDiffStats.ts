export interface DiffStats {
  insertions: number;
  deletions: number;
}

export interface DiffContent {
  oldString: string;
  newString: string;
  insertions: number;
  deletions: number;
}

/**
 * Extract oldString/newString and statistics from a patch diff string.
 * For create_file: oldString is empty, newString contains all + lines.
 * For update_file: oldString contains - lines, newString contains + lines.
 */
export function extractDiffContent(
  diff: string,
  operationType: 'create_file' | 'update_file' | 'delete_file',
): DiffContent {
  const lines = diff.split(/\r?\n/);
  const oldLines: string[] = [];
  const newLines: string[] = [];
  const contextLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('+')) {
      newLines.push(line.slice(1));
    } else if (line.startsWith('-')) {
      oldLines.push(line.slice(1));
    } else if (line.startsWith(' ')) {
      contextLines.push(line.slice(1));
    }
  }

  if (operationType === 'create_file') {
    return {
      oldString: '',
      newString: newLines.join('\n'),
      insertions: newLines.length,
      deletions: 0,
    };
  }

  let oldString = oldLines.join('\n');
  let newString = newLines.join('\n');

  if (operationType === 'update_file' && oldLines.length === 0 && contextLines.length > 0) {
    oldString = contextLines.join('\n');
    newString = [...contextLines, ...newLines].join('\n');
  }

  return {
    oldString,
    newString,
    insertions: newLines.length,
    deletions: oldLines.length,
  };
}

/**
 * Extract diff statistics from a patch diff string
 * Counts lines starting with + (insertions) and - (deletions)
 */
export function extractDiffStats(diff: string): DiffStats {
  const lines = diff.split(/\r?\n/);
  let insertions = 0;
  let deletions = 0;

  for (const line of lines) {
    if (line.startsWith('+')) {
      insertions++;
    } else if (line.startsWith('-')) {
      deletions++;
    }
  }

  return { insertions, deletions };
}

/**
 * Extract oldString and newString for a create_file operation
 */
export function extractCreateFileContent(diff: string): {
  oldString: string;
  newString: string;
} {
  const lines = diff.split(/\r?\n/);
  const newLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('+')) {
      newLines.push(line.slice(1));
    }
  }

  return {
    oldString: '',
    newString: newLines.join('\n'),
  };
}

/**
 * Extract oldString from original file content and compute newString by applying the diff
 */
export function extractUpdateFileContent(
  originalContent: string,
  diff: string,
): {
  oldString: string;
  newString: string;
} {
  // For update_file, we need to show the affected regions
  // Parse the diff to find what sections are being changed
  const chunks = parseDiffChunks(diff);

  if (chunks.length === 0) {
    return { oldString: '', newString: '' };
  }

  // Extract the affected lines from original content
  const originalLines = originalContent.split('\n');
  const affectedLines: string[] = [];
  const modifiedLines: string[] = [];

  for (const chunk of chunks) {
    const startLine = chunk.startLine;
    const deleteCount = chunk.deletions.length;

    // Add context lines before the change (up to 3 lines)
    const contextBefore = Math.max(0, startLine - 3);
    for (let i = contextBefore; i < startLine; i++) {
      if (originalLines[i] !== undefined) {
        affectedLines.push(originalLines[i]);
        modifiedLines.push(originalLines[i]);
      }
    }

    // Add deleted lines to oldString
    affectedLines.push(...chunk.deletions);

    // Add inserted lines to newString
    modifiedLines.push(...chunk.insertions);

    // Add context lines after the change (up to 3 lines)
    const contextAfter = Math.min(originalLines.length, startLine + deleteCount + 3);
    for (let i = startLine + deleteCount; i < contextAfter; i++) {
      if (originalLines[i] !== undefined) {
        affectedLines.push(originalLines[i]);
        modifiedLines.push(originalLines[i]);
      }
    }
  }

  return {
    oldString: affectedLines.join('\n'),
    newString: modifiedLines.join('\n'),
  };
}

interface DiffChunk {
  startLine: number;
  deletions: string[];
  insertions: string[];
}

function parseDiffChunks(diff: string): DiffChunk[] {
  const lines = diff.split(/\r?\n/);
  const chunks: DiffChunk[] = [];
  let currentChunk: DiffChunk | null = null;
  let lineNumber = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Parse @@ header to get line number
    if (line.startsWith('@@')) {
      const match = line.match(/@@ -?(\d+)/);
      if (match) {
        lineNumber = parseInt(match[1], 10) - 1;
      }
      continue;
    }

    // Skip section markers
    if (line.startsWith('***') || line === '@@' || line.startsWith('*** End')) {
      continue;
    }

    if (line.startsWith('-')) {
      if (!currentChunk) {
        currentChunk = {
          startLine: lineNumber,
          deletions: [],
          insertions: [],
        };
      }
      currentChunk.deletions.push(line.slice(1));
      lineNumber++;
    } else if (line.startsWith('+')) {
      if (!currentChunk) {
        currentChunk = {
          startLine: lineNumber,
          deletions: [],
          insertions: [],
        };
      }
      currentChunk.insertions.push(line.slice(1));
    } else if (line.startsWith(' ')) {
      if (currentChunk) {
        chunks.push(currentChunk);
        currentChunk = null;
      }
      lineNumber++;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}

/**
 * Extract content for delete_file operation
 */
export function extractDeleteFileContent(originalContent: string): {
  oldString: string;
  newString: string;
} {
  return {
    oldString: originalContent,
    newString: '',
  };
}
