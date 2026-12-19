export type GrepOutputMode = 'files_with_matches' | 'content' | 'count';

export interface GrepSearchParams {
  regex: string;
  searchPath: string;
  outputMode: GrepOutputMode;
  glob?: string;
  excludeGlob?: string;
  ignoreCase?: boolean;
  multiLine?: boolean;
  before?: number;
  after?: number;
  limit?: number;
}

export interface GrepFileMatch {
  filePath: string;
  mtime?: number;
}

export interface GrepContentMatch {
  filePath: string;
  lineNumber: number;
  content: string;
  matches?: { start: number; end: number }[];
}

export interface GrepCountMatch {
  filePath: string;
  count: number;
}

export interface GrepSearchResponse {
  success: boolean;
  error?: string;
  files?: GrepFileMatch[];
  numFiles?: number;
  contentMatches?: GrepContentMatch[];
  totalMatches?: number;
  shownMatches?: number;
  counts?: GrepCountMatch[];
  truncated?: boolean;
}
