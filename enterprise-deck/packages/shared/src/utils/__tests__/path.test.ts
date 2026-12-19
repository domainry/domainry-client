import { describe, it, expect } from 'vitest';
import {
  isWindowsPath,
  normalizePath,
  toPosixPath,
  isAbsolutePath,
  resolveFilePath,
  normalizeAbsolutePath,
  joinPath,
  relativePath,
  basename,
  dirname,
  extname,
} from '../path.js';

describe('isWindowsPath', () => {
  it('detects drive letter paths', () => {
    expect(isWindowsPath('C:/Users')).toBe(true);
    expect(isWindowsPath('d:\\Projects')).toBe(true);
  });

  it('detects UNC paths', () => {
    expect(isWindowsPath('//server/share')).toBe(true);
    expect(isWindowsPath('\\\\server\\share')).toBe(true);
  });

  it('rejects POSIX paths', () => {
    expect(isWindowsPath('/usr/local')).toBe(false);
    expect(isWindowsPath('./relative')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(isWindowsPath('')).toBe(false);
  });
});

describe('normalizePath', () => {
  it('converts backslashes to forward slashes', () => {
    expect(normalizePath('a\\b\\c')).toBe('a/b/c');
  });

  it('removes redundant segments', () => {
    expect(normalizePath('a/./b/../c')).toBe('a/c');
  });

  it('returns empty string for empty input', () => {
    expect(normalizePath('')).toBe('');
  });

  it('sanitizes dot-only results', () => {
    expect(normalizePath('.')).toBe('');
    expect(normalizePath('./')).toBe('');
  });
});

describe('toPosixPath', () => {
  it('is an alias for normalizePath', () => {
    expect(toPosixPath('a\\b')).toBe('a/b');
  });
});

describe('isAbsolutePath', () => {
  it('recognizes POSIX absolute paths', () => {
    expect(isAbsolutePath('/usr/local')).toBe(true);
  });

  it('recognizes Windows drive paths', () => {
    expect(isAbsolutePath('C:/Users')).toBe(true);
    expect(isAbsolutePath('D:\\Projects')).toBe(true);
  });

  it('rejects relative paths', () => {
    expect(isAbsolutePath('relative/path')).toBe(false);
    expect(isAbsolutePath('./relative')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(isAbsolutePath('')).toBe(false);
  });
});

describe('resolveFilePath', () => {
  it('returns normalized absolute path as-is', () => {
    expect(resolveFilePath('/workspace', '/usr/local/file.ts')).toBe('/usr/local/file.ts');
  });

  it('joins relative path with working dir', () => {
    expect(resolveFilePath('/workspace', 'src/file.ts')).toBe('/workspace/src/file.ts');
  });

  it('handles Windows absolute paths', () => {
    expect(resolveFilePath('C:/workspace', 'C:/other/file.ts')).toBe('C:/other/file.ts');
  });
});

describe('normalizeAbsolutePath', () => {
  it('returns empty string for empty input', () => {
    expect(normalizeAbsolutePath('')).toBe('');
  });

  it('strips trailing slashes', () => {
    const result = normalizeAbsolutePath('/usr/local/');
    expect(result.endsWith('/')).toBe(false);
  });

  it('preserves root slash', () => {
    expect(normalizeAbsolutePath('/')).toBe('/');
  });

  it('normalizes Windows drive letter to uppercase', () => {
    expect(normalizeAbsolutePath('c:/Users/test')).toBe('C:/Users/test');
  });
});

describe('joinPath', () => {
  it('joins segments with forward slashes', () => {
    expect(joinPath('a', 'b', 'c')).toBe('a/b/c');
  });

  it('normalizes the result', () => {
    expect(joinPath('a', './b', '../c')).toBe('a/c');
  });
});

describe('relativePath', () => {
  it('returns relative path when to is under from', () => {
    expect(relativePath('/workspace', '/workspace/src/file.ts')).toBe('src/file.ts');
  });

  it('returns empty string when paths are equal', () => {
    expect(relativePath('/workspace', '/workspace')).toBe('');
  });

  it('returns normalized to when not under from', () => {
    expect(relativePath('/workspace', '/other/file.ts')).toBe('/other/file.ts');
  });

  it('returns normalized to when from is empty', () => {
    expect(relativePath('', '/workspace/file.ts')).toBe('/workspace/file.ts');
  });

  it('handles case-insensitive comparison for Windows paths with same casing', () => {
    const result = relativePath('C:/Workspace', 'C:/Workspace/src/file.ts');
    expect(result).toBe('src/file.ts');
  });

  it('falls back to absolute path when drive letter casing differs', () => {
    // patheRelative is case-sensitive, so mismatched casing produces ".." prefix
    // which causes relativePath to return the normalized absolute path
    const result = relativePath('C:/Workspace', 'c:/workspace/src/file.ts');
    expect(result).toBe('C:/workspace/src/file.ts');
  });

  it('handles case-sensitive comparison for POSIX paths', () => {
    const result = relativePath('/Workspace', '/workspace/src/file.ts');
    expect(result).toBe('/workspace/src/file.ts');
  });
});

describe('basename', () => {
  it('extracts filename from path', () => {
    expect(basename('/usr/local/file.ts')).toBe('file.ts');
  });

  it('strips extension when provided', () => {
    expect(basename('/usr/local/file.ts', '.ts')).toBe('file');
  });

  it('returns empty string for empty input', () => {
    expect(basename('')).toBe('');
  });

  it('handles Windows paths', () => {
    expect(basename('C:\\Users\\file.txt')).toBe('file.txt');
  });
});

describe('dirname', () => {
  it('extracts directory from path', () => {
    expect(dirname('/usr/local/file.ts')).toBe('/usr/local');
  });

  it('returns empty string for empty input', () => {
    expect(dirname('')).toBe('');
  });

  it('sanitizes dot result', () => {
    expect(dirname('file.ts')).toBe('');
  });
});

describe('extname', () => {
  it('extracts extension', () => {
    expect(extname('/usr/local/file.ts')).toBe('.ts');
  });

  it('returns empty string for no extension', () => {
    expect(extname('Makefile')).toBe('');
  });

  it('returns empty string for empty input', () => {
    expect(extname('')).toBe('');
  });

  it('handles dotfiles', () => {
    expect(extname('.gitignore')).toBe('');
  });
});
